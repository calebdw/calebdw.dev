---
title: "Laravel boot time: 600 ms to 30 ms"
description: Every request was waiting on slow service providers and a full OPcache. Here's how I tracked it all down, and what fixed it.
published: 2026-12-28
tags: [laravel, php, performance]
---

In May of 2025, our Laravel app was taking about **600 ms** just to boot. That's before it had matched a route, run a controller or done anything that somebody had actually asked for. On a bad request it was closer to 800 ms.

When I was done, it was about **30 ms**. I also took about 200 ms off of the rest of the request, and our tests ran twice as fast in CI.

It was mostly a bunch of small things that had piled up over the years, and I'd bet your app has a few of them, too.

> [!NOTE] This started out as a thread
> I [posted about this](https://x.com/calebdw/status/1932866077521760597) back in June of 2025, and it's still the most popular thing I've ever posted. But you can only fit so much in a thread, so this is the whole story, with the code and one of the biggest fixes that I left out.
>
> Laravel and our app have both changed since then, so I've updated things where there's a better way to do it now.

> [!TIP] Don't feel like reading all of this?
> Give this prompt to your agent and let it go hunting.
>
> <details>
> <summary>The prompt</summary>
>
> ```md
> Find what makes this Laravel app slow on every request, and
> fix it without changing what the app does.
>
> Measure
>
> - Time the boot separately from the rest of the request.
> - Time register() and boot() for every service provider, and
>   start with the slowest.
> - Profile a few ordinary pages with Xdebug. Sort by how many
>   times each function is called, not just by time.
> - Measure with a setup like production: config, routes, events
>   and views cached, OPcache on, and dev tools off. Turn off
>   Xdebug whenever you're timing something. Don't change
>   APP_ENV.
> - Run php artisan optimize:clear before you run any tests.
> - Time each fix before and after. Revert it if you can't
>   measure a difference.
>
> Look for slow boots
>
> - Finder, glob() or scandir() in a service provider or in
>   bootstrap/app.php
> - Database queries in a service provider
> - Facades called in register() or boot(). Use
>   View::resolved() and friends instead.
> - Providers that only register bindings and could implement
>   DeferrableProvider
> - Work that could be done once by php artisan optimize
>
> Look for slow requests
>
> - Middleware and shared Inertia props that only some pages use
> - Permission checks that load or merge the same data again
> - Counts and other queries in the layout or the menu
> - Menus that get rebuilt on every page, when they only change
>   with the user's permissions or a deploy
> - Queries inside of accessors, and options loaded once per row
>
> Check the server
>
> - Call opcache_get_status() through PHP-FPM, not the CLI.
>   Report cache_full, the hit rate, and the free memory for
>   scripts and for interned strings.
> - Check that a deploy resets OPcache.
> - Check that CI runs php artisan optimize before the tests.
>
> Rules
>
> - If you cache something, say what clears it, and write a test
>   that proves it gets cleared.
> - Never cache permissions without a test that takes one away.
> - Ask before changing server settings or adding a package.
> ```
>
> </details>

## The short version

- [Measure your boot](#find-out-where-the-time-goes) one service provider at a time.
- [Don't search the filesystem](#dont-search-the-filesystem-on-every-request) on every request.
- [Skip the facades](#dont-use-facades-in-your-service-providers) in your service providers.
- [Defer the providers](#defer-the-providers-you-can) that only register bindings.
- [Check your OPcache.](#check-your-opcache) Seriously, go check it right now.
- [Only send what the page needs](#only-send-what-the-page-needs) from your middleware.
- [Check permissions once](#check-permissions-once), not 180,000 times.
- [Look at your menu](#look-at-your-menu), because it's on every page.
- [Cache the boot in your tests](#cache-the-boot-in-your-tests), too.
- [Keep Laravel up to date](#keep-laravel-up-to-date), because it keeps getting faster.

Table: Boot time on our staging server in 2025

| When                                    |  Boot time |
| --------------------------------------- | ---------: |
| Before                                  |     602 ms |
| After the first round of provider fixes |     342 ms |
| After the rest of them                  | 150–180 ms |
| After fixing OPcache                    | **~30 ms** |

These days it's usually around **20 ms**.

## Find out where the time goes

A slow boot is really easy to miss. It isn't in your controller, and it doesn't show up as a slow query. And since it happens on every request, you don't have a fast page to compare it to. Everything just feels a little sluggish.

The easiest way to see it is with [Laravel Debugbar](https://github.com/fruitcake/laravel-debugbar), which splits its timeline into "Booting" and "Application". On our staging server, the booting part said 700 ms.

That tells you there's a problem, but not where it is. For that, you need to know how long each service provider takes, and you can get that by extending Laravel's `Application` class and timing them as they load.

<details>
<summary>The code for timing your service providers</summary>

```php
// app/Application.php

namespace App;

use Closure;
use Illuminate\Foundation\Application as BaseApplication;
use Illuminate\Support\ServiceProvider;

class Application extends BaseApplication
{
    /** @var array<string, float> */
    public array $timings = [];

    public function register($provider, $force = false)
    {
        $name = is_string($provider) ? $provider : $provider::class;

        return $this->time(
            "register {$name}",
            fn () => parent::register($provider, $force),
        );
    }

    protected function bootProvider(ServiceProvider $provider): void
    {
        $this->time(
            'boot ' . $provider::class,
            fn () => parent::bootProvider($provider),
        );
    }

    private function time(string $label, Closure $callback): mixed
    {
        $start = hrtime(true);

        try {
            return $callback();
        } finally {
            $this->timings[$label] = (hrtime(true) - $start) / 1e6;
        }
    }
}
```

Use that class in `bootstrap/app.php` instead of Laravel's, and then dump the slowest ones from a route:

```php
// routes/web.php
Route::get('boot-times', fn () => collect(app()->timings)->sortDesc()->take(20));
```

Take it back out when you're done.

</details>

Here are the ones that stood out for us:

Table: Our slowest service providers on staging in 2025, before and after

| Provider                | Before |  After |
| ----------------------- | -----: | -----: |
| `ReportServiceProvider` |  93 ms | < 1 ms |
| `AuthServiceProvider`   |  60 ms |   6 ms |
| `PulseServiceProvider`  |  35 ms |  19 ms |

The top two were ours. I'd love to blame a package, but most of those took less than 5 ms each.

> [!IMPORTANT] Make your dev environment act like production
> You can measure all of this in your dev environment. You just have to make it a little more production-like first, or you'll end up chasing things that are only slow in development:
>
> - Run `php artisan optimize` to cache your config, routes, events and views.
> - Turn off Xdebug with `XDEBUG_MODE=off`.
> - Make sure OPcache is on.
> - Turn off your dev tools. When I timed our app for this post, [Telescope](https://laravel.com/docs/telescope) was adding about 115 ms to an 11 ms boot.
>
> Don't set `APP_ENV` to `production`, though. That can change what your app actually does, and all you want is for it to run like it does in production.
>
> Run `php artisan optimize:clear` when you're done, especially [before you run your tests](#cache-the-boot-in-your-tests).

## Don't search the filesystem on every request

We like for things to be discovered automatically. When you add a new report, it just shows up in the menu, and you don't have to register it anywhere. That's really nice to work with, but this is what it was doing underneath:

```php
// app/Providers/ReportServiceProvider.php
public function boot(): void
{
    $files = Finder::create()
        ->files()
        ->in(app_path())
        ->path('Reports')
        ->name('*.php');

    foreach ($files as $file) {
        $class = $this->classFromFile($file);

        if (is_subclass_of($class, Report::class)) {
            Reports::register($class);
        }
    }
}
```

That walks through thousands of files, and `is_subclass_of()` has to load every class it finds. We did that on every request, even the ones that had nothing to do with reports. And we got the exact same answer every time, because those files don't change until the next deploy.

We had this in a few places, and one of them was even worse. It searched for all of the directories, and then it searched each one of those again.

The one that annoyed me the most was for our event listeners, because I'm the one who put it there:

```php
// bootstrap/app.php
return Application::configure(basePath: dirname(__DIR__))
    ->withEvents(array_keys(iterator_to_array(
        Finder::create()
            ->directories()
            ->in(app_path())
            ->path('Listeners'),
    )))
    // ...
    ->create();
```

We were already running `event:cache` when we deployed, so Laravel never even looked at that list. PHP still has to build it before it can call the method, though, so we were spending **30 ms on every request** on something that got thrown away.

`withEvents()` only took an array back then, so there wasn't a good way around it. So I [added support for iterables](https://github.com/laravel/framework/pull/55699) to Laravel. Since 12.14, you can give it a `LazyCollection`, and it'll only search for the files if it actually needs the list:

```php
// bootstrap/app.php
return Application::configure(basePath: dirname(__DIR__))
    ->withEvents(new LazyCollection(
        fn () => Finder::create()
            ->directories()
            ->in(app_path())
            ->path('Listeners'),
    )->keys())
    // ...
    ->create();
```

### Cache the list when you deploy

At the time, I wrapped each of these in `Cache::remember()` and called it a day. It works, but you're still making a trip to Redis on every request, and you have to remember to clear it when you deploy.

> [!NOTE] We added this later
> We didn't start doing the rest of this section until May of 2026, but it's what I'd do from the start now.

`php artisan optimize` already writes your config, routes and events out to PHP files, and you can have it do the same for your own stuff. First, you need a command that does the slow part:

```php
// app/Console/Commands/CacheReports.php
#[AsCommand('reports:cache')]
class CacheReports extends Command
{
    public function handle(ReportFinder $finder, Filesystem $files): void
    {
        $files->replace(
            $this->laravel->bootstrapPath('cache/reports.php'),
            '<?php return ' . var_export($finder->find(), true) . ';',
        );
    }
}
```

`ReportFinder` is just that same `Finder` code moved into its own class. You'll also want a `reports:clear` command that deletes the file. Then tell Laravel about them in your service provider:

```php
// app/Providers/ReportServiceProvider.php
public function boot(): void
{
    $this->optimizes(
        optimize: 'reports:cache',
        clear: 'reports:clear',
        key: 'reports',
    );
}

/** @return list<class-string<Report>> */
private function reports(): array
{
    $cached = $this->app->bootstrapPath('cache/reports.php');

    return is_file($cached)
        ? require $cached
        : $this->app->make(ReportFinder::class)->find();
}
```

Now `php artisan optimize` builds your list along with everything else, and `optimize:clear` gets rid of it. Production only has to load one small PHP file, which OPcache keeps in memory. Locally there's no file, so new reports still show up on their own.

> [!NOTE] You don't need a command for each one
> We ended up with a bunch of these lists: reports, models, console commands and more. So now one class knows how to find all of them, and a single command writes them all out.
>
> It also keeps each list in a static property, so it only gets loaded once per process. That doesn't do much for a web request, but it matters a lot for tests, where the same process boots your app over and over.

### Look for queries, too

Our `AuthServiceProvider` had a similar problem. We defined a gate for every permission, so on every request it asked the database if the permissions table existed and then loaded every permission in it:

```php
// app/Providers/AuthServiceProvider.php
if (Schema::hasTable('permissions')) {
    $codes = Permission::pluck('code')->all();
}
```

The `hasTable()` was only there so that `artisan` wouldn't blow up before you'd run your migrations. I swapped it for a `try`/`catch` and cached the list, and that got us most of the way there.

> [!NOTE] You don't need a gate for each one, either
> This one's new, too. As of December of 2026, there's one `Gate::before()` that handles all of our permissions, and it doesn't load anything until somebody checks one. It looks roughly like this:
>
> ```php
> // app/Providers/AuthServiceProvider.php
> Gate::resolved(function (GateContract $gate): void {
>     $gate->before(fn (User $user, string $ability): ?bool =>
>         $user->hasPermission($ability) ?: null);
> });
> ```
>
> Returning `null` tells Laravel to keep going, so your policies and other gates still work.

## Don't use facades in your service providers

People seemed to like this tip the most, and it surprised me, too. Here's a pretty normal service provider:

```php
// app/Providers/ViewServiceProvider.php

use Illuminate\Support\Facades\View;

public function boot(): void
{
    View::composer('partials.nav', NavigationComposer::class);
}
```

All this does is register a view composer, so you'd think it'd be basically free. But as soon as you call a method on the `View` facade, Laravel has to build the whole view factory, along with the engines, the Blade compiler and anything else that's waiting on them. On my machine that was **about 100 ms**. If the request is an API call that returns JSON, you never needed any of it.

What you really mean is "if anybody ever needs the view factory, do this to it first." Every facade has a `resolved()` method for that:

```php
// app/Providers/ViewServiceProvider.php

use Illuminate\Support\Facades\View;
use Illuminate\View\Factory;

public function boot(): void
{
    View::resolved(function (Factory $view): void {
        $view->composer('partials.nav', NavigationComposer::class);
    });
}
```

If nothing ever asks for a view, the callback never runs. If the view factory has already been built, it runs right away, so you don't have to worry about what order your providers are in. Just make sure you use the `$view` it gives you.

I went through all of our providers and changed every one of these that I could find:

```php
// The boot() method of any service provider

Gate::resolved(function (GateContract $gate): void {
    $gate->define('viewPulse', fn (User $user) => $user->isAdmin());
});

Blade::resolved(function (BladeCompiler $blade): void {
    $blade->anonymousComponentPath(resource_path('views/orders'), 'orders');
});

Queue::resolved(function (QueueManager $queue): void {
    $queue->failing(fn (JobFailed $event) => $this->notify($event));
});
```

If a service doesn't have a facade, `callAfterResolving()` does the same thing. You'll see it all over the place in Laravel's own packages:

```php
// app/Providers/ReportServiceProvider.php
$this->callAfterResolving(ReportManager::class, function (ReportManager $reports): void {
    $reports->register($this->reports());
});
```

That's how we register our reports now. If a request doesn't use them, it never even loads the cached list.

You don't have to do this for every facade. `Route` and `Event` get used on pretty much every request anyway, so there's nothing to save. The ones to look for are views, Blade, gates, queues, mail, broadcasting, and any package that has its own manager.

## Defer the providers you can

If a provider only registers bindings, Laravel doesn't have to load it until somebody needs one of them. Implement `DeferrableProvider` and list what it provides:

```php
// app/Providers/PaymentServiceProvider.php

use Illuminate\Contracts\Support\DeferrableProvider;
use Illuminate\Support\ServiceProvider;

class PaymentServiceProvider extends ServiceProvider implements DeferrableProvider
{
    public array $singletons = [
        PaymentGateway::class => StripeGateway::class,
        TaxCalculator::class  => StripeTaxCalculator::class,
    ];

    public function provides(): array
    {
        return array_keys($this->singletons);
    }
}
```

Laravel keeps track of what each deferred provider offers in `bootstrap/cache/services.php`. When you ask for a `PaymentGateway`, it looks up which provider has it and loads it then. If you put your bindings in the `$singletons` property like this, there's only one list to keep up with, and you can't forget to add something to `provides()`.

Each one only saves you a little, but it only takes a minute to do.

> [!WARNING] Not every provider can be deferred
> If the `boot()` method registers routes, commands, event listeners or view composers, leave it alone. Those need to be there whether or not anybody asks for one of its bindings. And if you leave something out of `provides()`, Laravel won't know where to find it.

## Check your OPcache

By this point, the app was booting in 30 to 50 ms on my laptop, but staging was stuck somewhere around 150 to 180 ms. It was the same code with the same things cached, and I couldn't figure out why. I spent the longest time trying to debug it. Nothing in the profile stood out. Everything was just kind of slow.

Then I finally thought of OPcache. I asked our DevOps developer to take a look at it, and it turned out it was barely doing anything for us. Fixing it **took more than 100 ms off of every boot**, and I didn't even mention it in the thread. I should have.

PHP has to read and compile a file before it can run it. OPcache keeps the compiled version in memory so that only has to happen once. You can see how yours is doing with `opcache_get_status()`, and this is what staging said:

```php
// opcache_get_status()
[
    'cache_full' => true, // uh oh

    'memory_usage' => [
        'used_memory' => 134102128,
        'free_memory' => 14208, // 14 KB left out of 128 MB
        'current_wasted_percentage' => 0.0755, // has to hit 5% to restart
    ],

    'interned_strings_usage' => [
        'buffer_size' => 8388608,
        'free_memory' => 0, // completely full, too
    ],

    'opcache_statistics' => [
        'hits' => 597666,
        'misses' => 2253133, // almost 4x as many misses as hits
        'opcache_hit_rate' => 20.96, // should be around 99
    ],

    // ...
]
```

A hit rate of **21%** means that almost four out of every five times we loaded a file, PHP was reading and compiling it from scratch. There just wasn't any room left to keep it.

### Why it never fixed itself

You'd think a full cache would throw out the old stuff to make room, but OPcache doesn't do that. Whatever's in there stays in there, and everything else gets compiled every time.

It can start over by itself, but only once enough of its memory is "wasted" (5% by default). That's what happens to the old copy when a cached file changes and gets compiled again. Ours was at 0.08% and never going to get there, because of how we deploy.

Like a lot of people, we put each release in its own folder and then point a symlink at the new one:

```
/var/www/app/releases/101/vendor/laravel/framework/...
/var/www/app/releases/102/vendor/laravel/framework/...
/var/www/app/current -> releases/102
```

As far as OPcache is concerned, those are all different files. Every deploy adds another copy of the whole application, and the old copy never counts as wasted, because it never changed. We just stopped using it. So our cache was full of old releases that nobody would ever load again, and there was no room left for the one that was running.

### Reset it when you deploy

We restarted PHP-FPM and staging got noticeably faster, but it was full again later that same day. More memory helps, but if every deploy adds another copy, you're going to run out eventually. So now we clear it on every deploy, right after the symlink changes.

You can't do that with `php artisan`. The command line has its own separate OPcache (and it's off by default), so calling `opcache_reset()` from there doesn't do anything to your website. You have to go through PHP-FPM, and [CacheTool](https://github.com/gordalina/cachetool) can talk to its socket for you:

```bash
cachetool opcache:reset --fcgi=/run/php/php8.5-fpm.sock
```

We deploy with [Deployer](https://deployer.org), which already has a recipe for it:

```php
// deploy.php

require 'contrib/cachetool.php';

set('cachetool', '/run/php/php8.5-fpm.sock');

after('deploy:symlink', 'cachetool:clear:opcache');
```

The user you deploy as needs permission to use that socket, so you might have to change `listen.group` in your FPM pool.

### Give it enough memory

We gave it more room, too. These are the settings we changed:

```ini
; /etc/php/8.5/fpm/php.ini
opcache.memory_consumption = 256
opcache.interned_strings_buffer = 64
opcache.max_accelerated_files = 20000
```

Table: What we changed in OPcache

| Setting                   | Default |   Ours | Why                         |
| ------------------------- | ------: | -----: | --------------------------- |
| `memory_consumption`      |  128 MB | 256 MB | It was full                 |
| `interned_strings_buffer` |    8 MB |  64 MB | It was full, too            |
| `max_accelerated_files`   |  10,000 | 20,000 | We were going to outgrow it |

- **`memory_consumption`** is the total amount of memory. One release of our app takes up about 88 MB these days, so with 128 MB we couldn't even fit two of them. Production is already using about 90% of the 256 MB, so we're about to double it again.
- **`interned_strings_buffer`** is for strings that show up over and over, like class names, method names and array keys. PHP keeps one copy of each and shares it. Laravel apps have a ton of these, and 8 MB isn't much. It also **comes out of the total above**, so if you raise this one, you need to raise the other one with it.
- **`max_accelerated_files`** is how many files it can keep track of. We weren't close to the limit in 2025, so we didn't change this one until later. It's a good thing we did, because production has since gone past what the default can hold. A file can take up more than one spot, so compare `num_cached_keys` to `max_cached_keys` in the status instead of counting your files.

A lot of guides will also tell you to set `opcache.validate_timestamps = 0`, which stops PHP from checking whether your files have changed. We've left it on. If you do turn it off, then you *have* to reset OPcache when you deploy.

### Make sure your settings are really being used

I wish that was the end of it. In March of 2026, we moved those settings out of their own file and into `php.ini`. But PHP usually has two of those, one for the command line and one for FPM, and we put them in the wrong one.

Nothing broke and nothing complained. The settings just sat there while FPM quietly went back to the defaults. We didn't notice until December, when we checked production and saw `cache_full: true` all over again.

So check it from a web request, because `php -i` in a terminal will tell you about the wrong one. The easiest way is to add a route that only your developers can get to, and then just open it in your browser:

```php
// routes/web.php
Route::get('opcache-status', fn () => opcache_get_status(false))
    ->middleware(['auth', 'can:view-opcache']);
```

I checked production again while I was writing this. It had been up for 11 days, and the hit rate was **99.999%**. That's a little better than 21%.

> [!TIP] Go look at yours
> It takes two minutes. If `cache_full` is true, or your hit rate is under about 95% and the server's been up for a while, you've probably just found the easiest win in this whole post.

### How much does it matter?

While I was working on this post, I timed our app the way it is today. This is on my laptop, with the config, routes and events cached and Telescope turned off:

Table: Our boot time on my laptop in December of 2026

| OPcache | Boot time |
| ------- | --------: |
| Off     |    139 ms |
| On      | **11 ms** |

So even after everything else we've done, losing OPcache would put us just about back to where staging was stuck.

## Only send what the page needs

With the boot out of the way, I started looking at the rest of the request.

We use [Inertia](https://inertiajs.com), and its middleware lets you share data with every page. Ours was sharing a big config that only our admin pages use. It's expensive to put together, since it depends on what you're allowed to see, and it's a big chunk of JSON to send. Most of our pages never even looked at it.

So I added an `if`:

```php
// app/Http/Middleware/HandleInertiaRequests.php
public function share(Request $request): array
{
    $props = [
        ...parent::share($request),
        'currentUser' => fn () => $request->user()?->toResource(),
    ];

    if ($request->routeIs('admin.*')) {
        $props['adminConfig'] = AdminConfig::for($request->user());
    }

    return $props;
}
```

That **cut the application time in half** on all of those other pages, at least on my machine, and it made them smaller, too.

Go read through your middleware every once in a while. It's really easy to add something for one page and forget that every other page is paying for it.

> [!TIP] Don't send it twice
> Even the pages that need something like this don't need it every time. If you wrap a prop in `Inertia::once()`, the browser hangs on to it, and your server doesn't have to build it again on the next page:
>
> ```php
> // app/Http/Middleware/HandleInertiaRequests.php
> $props['adminConfig'] = Inertia::once(
>     fn () => AdminConfig::for($request->user()),
> );
> ```

If only some of your pages use a prop, you can also wrap it in `Inertia::optional()` or `Inertia::defer()`, so that it only gets loaded when a page asks for it.

## Check permissions once

This one's my favorite. I still didn't have a specific slow page in mind, so I picked an ordinary one, profiled the whole request with Xdebug, and opened it in [KCacheGrind](https://kcachegrind.github.io).

```ini
; xdebug.ini
xdebug.mode = profile
xdebug.start_with_request = trigger
xdebug.output_dir = /tmp
xdebug.profiler_output_name = cachegrind.out.%R.%t
```

With those settings it only profiles a request if you add `?XDEBUG_TRIGGER=1` to the URL, and the `%R` puts the URL in the file name so you can tell them apart.

> [!TIP] Try Excimer, too
> Xdebug is great for counting calls, but it adds a little time to every one of them, so small functions look slower than they really are. When I want to know where the *time* is going these days, I use [Excimer](https://github.com/wikimedia/php-excimer). It takes a sample every so often instead, so it barely slows anything down.

Most people sort by time, but try sorting by the number of calls. One line in our permission check was running **179,284 times in a single request**.

Here's the basic idea of what it was doing. A user can have permissions of their own, and they can also get them from their roles:

```php
// app/Models/User.php
public function hasPermission(string $permission): bool
{
    return $this->roles
        ->flatMap->permissions
        ->merge($this->permissions)
        ->contains('name', $permission);
}
```

We were already caching the queries for the length of the request, so this looked fine. But every time you asked about one permission, it went through *every* role and *every* permission to build the whole list, and then it threw the list away. A page with our menu on it asks over 300 times.

### Find out if it's worth fixing

Before I touched anything, I did something really dumb:

```php
// app/Models/User.php
public function hasPermission(string $permission): bool
{
    return true;
}
```

That took the application time from about 380 ms to about 220 ms. It isn't a fix, obviously, but it told me the most I could possibly save was 160 ms, and that was worth going after. If you can fake the slow part and the page doesn't get any faster, you just saved yourself an afternoon.

### Let the database do the merging

Databases are really good at this kind of thing, so I moved the merging into a view. This uses my own [laravel-sql-entities](https://github.com/calebdw/laravel-sql-entities) package, which lets you keep your views in classes instead of burying them in migrations:

```php
// database/entities/Views/UserPermissionsView.php

use CalebDW\SqlEntities\View;

class UserPermissionsView extends View
{
    public function definition(): string
    {
        return <<<'SQL'
            SELECT pu.user_id, p.name AS permission
            FROM permission_user pu
            JOIN permissions p ON p.id = pu.permission_id

            UNION

            SELECT ru.user_id, p.name AS permission
            FROM role_user ru
            JOIN permission_role pr ON pr.role_id = ru.role_id
            JOIN permissions p ON p.id = pr.permission_id
            SQL;
    }
}
```

Now it only takes one simple query to get everything a user can do. It works the other way around, too. If you need to find everybody who can approve invoices, whether it's from a role or not, that's just a `whereIn()`:

```php
User::query()->whereIn('id', UserPermissionsView::query()
    ->select('user_id')
    ->where('permission', 'approve-invoices'));
```

> [!NOTE] This gets nicer in Laravel 14
> I [added subquery support to `whereKey()`](https://github.com/laravel/framework/pull/61496), so you won't have to spell out the `id` column anymore:
>
> ```php
> User::query()->whereKey(UserPermissionsView::query()
>     ->select('user_id')
>     ->where('permission', 'approve-invoices'));
> ```
>
> Don't try it on Laravel 13, though. It'll use `=` instead of `in`, and you'll either get an error or only one user back, depending on your database.

### Then cache it

Permissions hardly ever change, so there's no reason to look them up on every request, either:

```php
// app/Models/User.php
public function hasPermission(string $permission): bool
{
    return in_array($permission, $this->allPermissions(), true);
}

/** @return list<string> */
public function allPermissions(): array
{
    return Cache::memo()->remember(
        "permissions:{$this->id}",
        now()->addWeek(),
        fn () => UserPermissionsView::query()
            ->where('user_id', $this->id)
            ->pluck('permission')
            ->all(),
    );
}
```

There are two layers here. Redis remembers the list between requests, and `Cache::memo()` remembers it for the rest of this one, so 300 checks only make one trip to Redis. My first version just kept the list in a property instead, and that works fine, too.

Then you have to clear it whenever something changes. If you change one user, clear that user. If you change a role, clear everybody who has it:

```php
// app/Listeners/ClearPermissionCache.php
class ClearPermissionCache
{
    public function handle(PermissionsChanged $event): void
    {
        foreach ($event->userIds as $id) {
            Cache::memo()->forget("permissions:{$id}");
        }
    }
}
```

That got the application time down to about **240 ms**. The best I could've done was 220 ms, so I was pretty happy with it.

Somebody asked me if our cache usage went through the roof. It's one small array per user, so we didn't notice a difference.

> [!CAUTION] Test that it gets cleared
> If you get this wrong, somebody keeps access that you already took away, and nothing is going to tell you. Two things to watch out for:
>
> - `attach()`, `detach()` and `sync()` only fire model events if the relation has its own pivot model, so you need `->using(RoleUser::class)` on it.
> - The property that maps those events is `$dispatchesEvents`. If you spell it wrong, Laravel ignores it and you won't get an error. Put `#[Override]` on it, and PHP 8.5 will catch that for you.
>
> So write a test that gives somebody a role, checks that they have access, takes the role away, and checks that they don't:
>
> ```php
> // tests/Feature/PermissionsTest.php
> it('forgets a role as soon as you take it away', function (): void {
>     $user = User::factory()->create();
>     $role = Role::factory()->allowing('approve-invoices')->create();
>
>     $user->roles()->attach($role);
>     expect($user->can('approve-invoices'))->toBeTrue();
>
>     $user->roles()->detach($role);
>     expect($user->can('approve-invoices'))->toBeFalse();
> });
> ```

## Look at your menu

Our menu has little badges on it, like how many support tickets are open. Each badge was a query, and the menu is on every page. Nobody needs that number to be right down to the second, so I cached the counts for a few minutes, and that took almost **80 ms** off of every page:

```php
// app/Menus/MainMenu.php
MenuItem::make('Support Tickets')
    ->badge(fn () => Cache::remember(
        'menu.open-tickets',
        now()->addMinutes(5),
        fn () => Ticket::query()->open()->count(),
    ));
```

The next morning I looked at it again and realized we didn't even need two of the three, so I deleted them. That's the best kind of optimization, and I should've started there.

### Cache the menu itself

> [!NOTE] We added this later
> This wasn't part of the original work. We only started doing it in December of 2026, so it isn't in any of the 2025 numbers.

Getting rid of those queries helped, but we were still building the whole menu on every page, and checking all of those permissions to do it. The links you can see only change when your permissions do, or when we deploy. So now we cache the finished menu for each user and put both of those in the key:

```php
// app/Menus/MainMenu.php
$key = implode(':', [
    'menu',
    $user->id,
    md5(json_encode($user->allPermissions())),
    filemtime(app()->getCachedConfigPath()),
]);

$menu = Cache::remember($key, now()->addWeek(), fn () => $this->build($user));
```

The hash covers everything the user is allowed to do. The last part is when the config was cached, which happens on every deploy. If either one changes, you get a new key and a new menu, so **there's nothing to clear**.

Only do this when your config is cached. Otherwise that file won't be there, and you'd have to keep clearing your cache while you're working on the menu.

The badge counts and the highlighted link can still change on any page, so we add those after the menu comes out of the cache.

### Watch out for hidden queries

I also ran into a couple of things that are really easy to miss:

- **Options that get loaded for every row.** We had a dropdown in a table, and it was running the same query again for each row. Wrapping it in `once()` fixed that.
- **Queries hiding in accessors.** Something like `$customer->has_orders` doesn't look like a query, but it is if it's calling `$this->orders()->count()`. If you've already loaded the relation, use `$this->orders->count()` without the parentheses, and it'll count what you have.

```php
// app/Models/Category.php
public static function options(): array
{
    return once(fn () => self::query()
        ->orderBy('name')
        ->pluck('name', 'id')
        ->all());
}
```

> [!NOTE] Laravel can catch a lot of these now
> In January of 2026, we turned on [automatic eager loading](https://laravel.com/docs/13.x/eloquent-relationships#automatic-eager-loading). If you loop over some orders and touch `$order->customer`, Laravel loads the customers for all of them at once:
>
> ```php
> // app/Providers/AppServiceProvider.php
> Model::automaticallyEagerLoadRelationships();
> ```
>
> It can't help with the two above, though. Calling `orders()` with the parentheses always starts a new query.

## Cache the boot in your tests

A deployed app boots once per request. A test suite boots once per *test*, and we had thousands of them. So a slow boot hurts you there more than anywhere else.

> [!NOTE] This is only the beginning
> This section is what I did back in 2025. I've gone way further with our tests since then, and that needs its own post. It's coming soon, so [follow me on X](https://x.com/calebdw) or [subscribe to the RSS feed](/rss.xml) if you don't want to miss it.

My fix was to run `php artisan optimize` in CI before the tests. Everybody does that when they deploy, but I'd never seen anybody mention doing it for their tests. It was one line, and it made ours run **about twice as fast**.

> [!CAUTION] Don't run optimize before your tests on your own machine
> Once your config is cached, Laravel ignores the environment variables in `phpunit.xml`. Your tests will use whatever was in your `.env` when you cached it, and that's probably your **development database**. If they use `RefreshDatabase`, it'll get wiped.

### Other things we changed in CI

I left these out of the thread, but they helped, too, and you can still do both of them today.

**Let Postgres be careless.** Normally it makes sure that everything is safely on the disk before it tells you it's done. That's what you want in production, but in CI you're going to throw the database away in a few minutes anyway. So we turned all of that off:

```yaml
# .gitlab-ci.yml
services:
  - name: postgres:18
    alias: postgres
    command: [
      "postgres",
      "-c", "fsync=off",
      "-c", "synchronous_commit=off",
      "-c", "full_page_writes=off",
    ]
```

**Use one big job instead of four small ones.** We'd split our tests into four groups by hand, with four processes in each, and a fifth job to put the code coverage back together. Every job had to start its own containers and load its own database, and they all had to wait on whichever group was the slowest. Now it's one job with 16 processes, and Pest hands out the next file to whoever's free. We got to delete a bunch of YAML, too.

## Why not just use Octane?

I got this one a lot, and it's a fair question. [Octane](https://laravel.com/docs/octane) boots your app once and keeps it in memory, so the boot time pretty much goes away.

We weren't ready for it. It's a big, old application with plenty of code that assumes everything starts fresh on every request, and cleaning all of that up wasn't a priority for the business. I did most of the original work in this post in about a week and a half.

It also wouldn't have fixed everything. Octane would've hidden our slow service providers, but the permission checks, the shared props and the menu all happen after the boot, so they would've been just as slow. And if you do want to use it someday, cleaning up your service providers is a good place to start.

We're still on PHP-FPM today, but we're a lot closer to being ready than we were.

## Keep Laravel up to date

When I find something slow these days, it isn't always in our code. So I'm still sending fixes to Laravel, and a bunch of them came out in 13.49. Two of them fit right in here:

- **[Callbacks like `resolved()` cost less.](https://github.com/laravel/framework/pull/63071)** Laravel used to go through every one of them each time it built an object. Now it remembers which ones apply, which cut the time to build an object about in half in my benchmark.
- **[Middleware doesn't get built twice.](https://github.com/laravel/framework/pull/63075)** After sending the response, Laravel would build all of your middleware again just to see if any of them had a `terminate()` method. Now it checks first. For one of our pages, that step went from 0.51 ms to 0.11 ms.

Those are small, but you get them on every request, and all you have to do is run `composer update`.

## Start by looking

None of this was very complicated. Most of the fixes were only a few lines, and a couple of them were just deleting something. But nothing was ever broken, so nobody went looking. It just got a little slower every time somebody added something, until every request was waiting over half a second before it even got started.

You won't know if yours is doing the same thing until you look. So open up Debugbar and see how long your app takes to boot. Then go check your OPcache. It only takes two minutes, and it might be the easiest 100 ms you ever get back.

And if you find something good, [come tell me about it](https://x.com/calebdw). I'd love to know how much you got yours down.

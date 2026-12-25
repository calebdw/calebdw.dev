---
title: "22k Laravel Pest tests: 24 minutes to under 2"
description: No, I didn't shard it or throw more cores at it. It was already running in parallel. This was all profiling, deleting tests that weren't needed, and cutting out wasted work.
published:
tags: [laravel, pest, testing, performance]
---

Not long ago, a full run of our test suite would take **24 minutes and 28 seconds** on my laptop. Now it takes **1 minute and 52 seconds** on the same laptop with the same 16 processes.

The suite started with about 22k tests and ended up with just under 20k, because it turns out we didn't need all of them. That helped, but most of the time I saved came from making the rest of them do less work.

CI was even worse. We run our own GitLab runners, so when a bunch of developers push at the same time, all of their jobs are fighting over the same machines. With code coverage on, the tests took a median of **45 minutes**, and sometimes 55 minutes. Even without coverage you were looking at about 18 minutes normally and 32 minutes when things were busy, which is a long time to sit around just to find out you broke one test.

These days the test job takes about **four minutes** in CI, or about **nine minutes** with code coverage.

The funny thing is that we didn't have a handful of awful tests to blame. If you'd sorted our tests by time, most of them would've looked fine. The median test took about half a second, but nearly all of that was setup. It was quite literally death by twenty thousand cuts. If every test wastes half a second and you have 20k of them, that's **2 hours and 47 minutes** of wasted work, and even spread across 16 processes it still adds more than ten minutes to every run.

> [!TIP] Don't feel like reading all of this?
> Give this prompt to your agent and let it go hunting. It covers pretty much everything in this post.
>
> <details>
> <summary>The prompt</summary>
>
> ```md
> Find what makes this Pest suite slow, and fix it without
> weakening any test that proves something.
>
> Goal: get a full run under [2 minutes]. Keep going until
> you're there or can show there's nothing left worth fixing.
>
> Measure
>
> - Turn Xdebug off. Run the suite in parallel, with nothing
>   else running on the machine.
> - Profile an empty feature test, then a full run.
> - Add up the test times by file, and start with the slowest.
> - Time each change at least 3 times before and after,
>   alternating.
> - Revert any speedup you can't measure. Commit each fix by
>   itself.
> - Run the full suite after each round. Everything must still
>   pass.
> - Don't stop at the first big win. Profile again and keep
>   looking.
>
> Look for tests that prove nothing
>
> - An enum, map, constant or config value written out a second
>   time
> - ShouldQueue, tries, listeners, plain casts and plain
>   relations
> - Anything Laravel or a package already tests
> - A hard-coded limit or page size
> - A permission you can already see on the route or controller,
>   if the permission system has its own tests. Keep the
>   sensitive ones.
> - A case that a cheaper test already covers
> - Null and type checks right before an assertion that covers
>   them (keep them if everything after would also pass on null)
>
> Look for tests that could move down a layer
>
> - Browser tests that never use JavaScript, which could be HTTP
>   tests
> - HTTP tests that only check one class, which could call it
>   directly
> - Classes that only need the container, not a database or a
>   request
> - Models that are saved but never queried
> - Listeners that are tested by firing their event. Call them
>   directly.
> - Classes that do too much to test without half of the
>   application
>
> Look for work every test repeats
>
> - Providers that query, scan files or write static state on
>   boot
> - Booting the application. If the installed version of Octane
>   has the WithApplicationSandbox trait, use it. Otherwise, use
>   whichever of Laravel's WithCachedConfig, WithCachedRoutes,
>   WithCachedCommands and WithCachedEvents traits this version
>   has.
> - New database connections for every test. If the tests roll
>   back, use Laravel's WithCachedConnections trait. If this
>   version doesn't have it, make the connections persistent, but
>   only in the test case.
> - Migrating, truncating or seeding instead of rolling back
> - Caches that start empty in tests and load a whole table. If
>   the value can't change while the process runs, keep it in a
>   static property.
> - Slow middleware, service providers, model events and
>   permission checks
> - Password hashing with BCRYPT_ROUNDS above 4
>
> Look for work no test reads
>
> - Navigation, layouts, asset tags and deferred props nobody
>   asserts
> - PDFs, images, real HTTP requests and other external
>   processes. Fake them, and keep a test or two that run the
>   real thing.
> - Factories that create optional or random numbers of children
> - A beforeEach() that builds what only some tests in the file
>   use
> - Several tests that build the same records or make the same
>   request
> - Dataset cases that all take the same branch
>
> Look for waste around the tests
>
> - truncate(), sleep(), wait() and unfaked timeouts
> - Retries and other code that really sleeps in tests. If this
>   version of Laravel has Sleep::preventStraySleeping(), use it
>   to find them.
> - Time before the first test: creating, copying or dropping
>   databases
> - Forced garbage collection, worker restarts and other old
>   workarounds
> - Test files that aren't part of any test suite
>
> Rules
>
> - Read the code a test covers before you delete the test. List
>   each one you delete, and why.
> - Every test you keep must still prove what it proved before.
> - After merging tests, break the code and check that the test
>   fails.
> - Ask before adding a package, changing what the app does, or
>   splitting up a class.
> - Fix the root cause. Don't raise a limit or a timeout, or add
>   shards, to get around it.
> - If the cause is in a package, say so. Don't edit vendor/.
> ```
>
> </details>

## The short version

If you only have a minute, here's what to look for:

- [Make a lot of passes](#expect-to-make-a-lot-of-passes), and don't settle for the first big win.
- [Delete the tests you don't need.](#delete-your-tests-no-seriously) No, seriously.
- [Clean up the tests you keep](#clean-up-the-tests-you-keep) by dropping extra assertions.
- [Profile an empty test](#profile-an-empty-test), since every test pays for what it does.
- [Boot the application once](#boot-the-application-once) per process. If I started over, I'd do this first.
- [Keep your database connections open](#keep-your-database-connections-open) between tests.
- [Use unit tests](#move-what-you-can-to-unit-tests) when you don't need the whole application.
- [Call your listeners directly](#call-your-listeners-directly) instead of firing the event.
- [Save browser tests](#use-the-cheapest-test-you-can) for things that need a browser.
- [Stop redoing work](#stop-redoing-the-same-work) that can't change while the tests run.
- [Speed up your hot paths](#speed-up-your-hot-paths), since tests run them constantly.
- [Don't render what you don't check](#dont-render-what-you-dont-check), like menus and PDFs.
- [Create fewer records](#create-fewer-records), starting with your factory defaults.
- [Combine related tests](#combine-related-tests) that make the same request.
- [Don't truncate tables](#dont-truncate-tables), because it's slower than it sounds.
- [Don't sleep in your tests](#dont-sleep-in-your-tests), and catch the code that does.
- [Check what runs before the first test.](#check-what-runs-before-the-first-test) Ours took four minutes.
- [Fix the root cause](#fix-the-root-cause) before you throw more hardware at it.
- [Be picky about new tests](#be-picky-about-new-tests), or it'll get slow again.

## Expect to make a lot of passes

You're not going to go from 24 minutes to 2 minutes in one sitting. It took me nine rounds over about a week, with agents running through the night on some of them.

There wasn't some master plan, either. Sometimes I'd start with a profile of the whole suite. Other times I'd just pick something, like our factories, the browser tests or the seeders, and tell an agent to dig in and see what it could find. (The seeders don't run during our tests, but they do make you wait longer before you can start them.) I'd measure whatever came out of it, keep what helped, and go again.

Table: The full suite on my laptop with 16 processes and Xdebug off

| Round  |                 Time | What I was mostly working on                             |
| ------ | -------------------: | -------------------------------------------------------- |
| Before | **24:28**[^old-code] |                                                          |
| One    |     13:30[^estimate] | Slow boot code, heavy factories, tests we didn't need    |
| Two    |                 9:25 | Database connections, permissions, config and routes     |
| Three  |                 3:43 | Worker databases, PDFs, the 200 slowest files            |
| Four   |                 3:38 | Factory defaults                                         |
| Five   |                 2:50 | More boot code, factories and browser tests              |
| Six    |                 2:28 | Database round trips and query planning                  |
| Seven  |                 2:16 | Eloquent overhead, browser tests that could share a page |
| Eight  |                 2:13 | Garbage collection                                       |
| Nine   |             **1:52** | Booting the application once, plus some smaller fixes    |

[^old-code]: A little inflated, since some tests timed out in this run. It's still about 11 times faster without them.

[^estimate]: An estimate, since I only timed round one with Xdebug on.

You can see how quickly the gains dry up. The first three rounds took us from over 24 minutes to under four minutes, and then round four only got five seconds back. But then round five took off another 48 seconds, so one slow round doesn't mean you're done.

> [!TIP] Don't settle
> Round one cut our time almost in half, and it would've been really easy to call that a win and move on. I kept setting a lower goal instead. First I told my agents I wanted to get under five minutes. Once we were there, I wanted under two minutes.
>
> At 2:13, I honestly didn't know if that was even possible. Agents will also happily tell you they're finished, so I kept telling them we weren't done yet and to go find something else. The biggest change of the last round, booting the application once, came after that.

The slow part also kept moving on me. At first it was booting the app, then database connections, then a database copy I didn't even know was slow, and then factories. I couldn't have guessed that order up front, which is why you want to profile again after each round.

Measure what you fix, too, because not everything that looks wasteful is worth your time. One change got rid of 110k database queries per run and saved a whole two seconds.

You can also get a long way with timings you already have. Run Pest with `--log-junit` and it'll write out how long every test took, so you can add those up by file and go after the most expensive ones first. For us, the slowest 100 files out of 1,944 were a third of the total test time.

I used AI agents for a lot of the profiling and editing. For the 200 slowest files, I split the work up between several of them and gave each one its own workspace and database. They timed every file three times before and after, and committed each one separately. The one rule they couldn't break was that a test still had to prove whatever it proved before. They ended up changing 135 files and leaving the other 65 alone because there wasn't much left to cut.

I could keep going. About 93% of the time is now spent inside the tests themselves, creating records and making requests, so I could take the next 200 slowest files and trim those down, and after that there'd be another 200. At some point you have to call it quits, though, and getting under two minutes really exceeded my expectations.

## Delete your tests. No, seriously.

You don't have to speed up a test that isn't there. I got ours down from **22,086 tests to 19,417** by merging some and deleting the ones that weren't doing anything for us. Our code coverage barely noticed, going from 72.7% to 72.4%.

Agents are really good at writing tests, and our coverage has gone up a lot since they started writing ours. But agents also write plenty of stupid tests that don't check anything worthwhile (so do developers sometimes). We'd added thousands of tests in about a month, and we were paying to run every one of them on every push.

Here are the kinds of tests I got rid of. I've changed the names and trimmed them down, but they're all based on real ones.

### Writing the same map twice

```php
enum InvoiceStatus: string
{
    case Open = 'open';
    case Paid = 'paid';
    case PastDue = 'past_due';

    public function label(): string
    {
        return match ($this) {
            self::Open => 'Open',
            self::Paid => 'Paid',
            self::PastDue => 'Past due',
        };
    }
}

it('labels each status', function (
    InvoiceStatus $status,
    string $label,
): void {
    expect($status->label())->toBe($label);
})->with([
    [InvoiceStatus::Open, 'Open'],
    [InvoiceStatus::Paid, 'Paid'],
    [InvoiceStatus::PastDue, 'Past due'],
]);
```

All this does is repeat the enum. You can look at the `match` and see that it's right, and if you ever change a label, now you get to change it in two places.

### Checking that a setting is what you set it to

```php
it('reads the shipped defaults', function (): void {
    expect(resolve(ExportSettings::class))
        ->queueName->toBe('long')
        ->maxRows->toBe(50000)
        ->retentionDays->toBe(60);
});
```

This kind is a real pain in the butt. Say you decide to keep exports for 90 days instead of 60 days. You change the setting, push it up, and the pipeline fails because some test still says 60. Nothing was broken. You just have to go make the same change again in the test and wait on CI a second time.

### Testing the framework

```php
it('is queued', function (): void {
    expect(new SendInvoice())->toBeInstanceOf(ShouldQueue::class);
});

it('is tried three times', function (): void {
    expect(new SendInvoice())->tries->toBe(3);
});

it('listens for the event', function (): void {
    Event::fake();
    Event::assertListening(InvoicePaid::class, SendReceipt::class);
});

it('uses its own query builder', function (): void {
    expect(Invoice::query())->toBeInstanceOf(InvoiceBuilder::class);
});
```

You can open the class and see `implements ShouldQueue` right there at the top. Laravel already tests that queued jobs get queued and that listeners get called, and your packages have their own tests too. We had **92 tests** that did nothing but check that an event had a listener, plus another 30 checking that a model used its own query builder, and they were all booting the whole application to do it.

### Creating 101 records to test a limit of 100

```php
beforeEach(function (): void {
    test()->logs = LoginLog::factory()->count(101)->create();
});

it('shows 100 logs on a page', function (): void {
    expect(resolve(LoginReport::class)->page(1))->toHaveCount(100);
});
```

The limit is hard-coded, so you can just go read it. To test it you have to create more records than the limit, and in our case that happened in a `beforeEach()`, so every test in the file was creating 101 records whether it cared about the limit or not. That file creates three now.

### Checking a permission you can already see

```php
#[Authorize('view-revenue-report')]
public function show(): Response
{
    // ...
}
```

Look at the controller and there it is. You need that permission to see the page. Do you really need one HTTP test to prove that it lets you in with the permission, and another to prove that it keeps you out without it?

Now do that for every endpoint you have. All you're really doing is testing your permission system over and over again, and that should already have its own tests. You're also logging in a user and making a request every time, which [isn't cheap](#use-the-cheapest-test-you-can). And if you ever decide that page needs a different permission, now you have to go update the test, too.

I deleted **597 tests** like that. They would catch somebody forgetting the `#[Authorize]`, but that's easy to spot when you review the code. If something is really sensitive, then sure, write a test for it. But not every page and every endpoint needs one when you can just look at the code and see it.

### So what should you test?

Test the complicated stuff, where you could read the code and still not be sure it's right:

```php
it('charges a late fee unless a customer is exempt', function (): void {
    // ...
});
```

A fallback, a calculation, or a rule with a bunch of exceptions deserves a test. So do your own scopes and custom casts, and any access rule that depends on more than a permission, like who owns the record. If a unit test already covers all the cases, one feature test is enough to show that everything's hooked up.

And sometimes you just need to make a change, and it doesn't need a test at all.

> [!TIP] Not sure if you can delete a test?
> Think about what would have to break for it to fail. If all you can come up with is "somebody changed this on purpose", you probably don't need it. Just make sure you read the code it covers first.

## Clean up the tests you keep

The tests that are worth keeping can usually be a lot simpler. One thing I saw all over the place was a pile of assertions leading up to the one that mattered:

```php
expect($invoice)->not->toBeNull();
expect($invoice)->toBeInstanceOf(Invoice::class);
expect($invoice->status)->toBe(InvoiceStatus::Paid);
expect($invoice->total)->toBe(5000);
```

If `$invoice` were null, it couldn't have a status of `Paid`, so the third line would've failed anyway. The first two aren't telling you anything new. You can drop them and chain the rest:

```php
expect($invoice)
    ->status->toBe(InvoiceStatus::Paid)
    ->total->toBe(5000);
```

> [!WARNING] Watch out for null
> When you chain properties like this, Pest treats any property on `null` as `null`. That means `expect($invoice)->deleted_at->toBeNull()` passes even if there's no invoice at all. If every check after it would also pass on null, keep the `not->toBeNull()`.

The same goes for checking that a record exists right after you created it, that it has the values you just gave it, or that a method returns the type it already declares. PHP will let you know if that last one is wrong.

To be honest, this won't save you much time by itself, since an assertion only takes a few microseconds. What you get is a test where you can see what it's actually checking. The real savings come when an assertion was the only reason for an extra query, record or page load, because then all of that can go too.

While you're in there, make sure all of your tests are actually running. We had six files that weren't part of any test suite, and nobody had noticed.

Once you've cleaned things up, write your rules down somewhere your agents will read them. They copy whatever tests are already there, so otherwise the bad ones will come right back.

## Profile an empty test

Write a feature test that doesn't do anything and profile it. Ours took **99 ms**, and that was running all by itself. In a full run, 16 processes are fighting over the same laptop and most tests are creating records too, which is how you get from there to half a second.

Most of the 99 ms came down to three things:

Table: Where the time went in an empty feature test

| What it was doing                              | Time per test |
| ---------------------------------------------- | ------------: |
| Searching the filesystem for Artisan commands  |         36 ms |
| Reconnecting to Postgres                       |         24 ms |
| Reading the cached config and routes from disk |         21 ms |

That doesn't sound like much until you multiply it by ~20k tests. Each of those was costing us somewhere between 7 and 12 minutes of processing time per run.

I picked up a few things about profiling along the way:

- **Turn off Xdebug when you're timing things.** Our container had `XDEBUG_MODE=coverage` on all the time, which nearly doubled how long the tests took.
- **Use a sampling profiler for full runs.** Xdebug's profiler adds a little time to every function call, so code that makes a lot of small calls looks much worse than it is. [Excimer](https://github.com/wikimedia/php-excimer) has almost no overhead, so you can leave it running on every worker.
- **Don't take the profiler's word for it.** One profile told me we were spending 45 seconds a run setting up Faker. I'd already committed a fix when I timed it by itself and found out it was closer to one second, so I backed it out.

## Boot the application once

Laravel builds a brand new application for every single test. I spent eight rounds making that faster before I finally asked why we were even doing it ~20k times in the first place.

**Octane already solved this for web requests**. It boots the application once, gives each request its own copy, and cleans up afterwards. Tests aren't all that different, so I wrote a trait that does the same thing for them, and it's been [merged into Octane](https://github.com/laravel/octane/pull/1209):

```php
use Illuminate\Foundation\Testing\TestCase as BaseTestCase;
use Laravel\Octane\Testing\WithApplicationSandbox;

abstract class TestCase extends BaseTestCase
{
    use WithApplicationSandbox;
}
```

Table: Before and after booting the application once

|                                        | New application per test | One application | Saved |
| -------------------------------------- | -----------------------: | --------------: | ----: |
| A new Laravel app with 300 small tests |                    2.0 s |      **0.75 s** |   63% |
| Our suite                              |                  122.8 s |     **112.6 s** |    8% |
| One of our empty feature tests         |                   4.9 ms |      **1.3 ms** |   73% |
| Peak memory per process                |                   593 MB |     **~155 MB** |   74% |

It only saved us 8% because I'd already spent so long making the boot faster. If I were starting over, I'd do this first and skip a lot of that work.

> [!TIP] You don't have to run Octane in production
> We don't. You can install Octane as a dev dependency and just use the trait in your tests.
>
> You'll probably have to fix a few things first, since your tests won't get a brand new application every time anymore. The Octane docs have [a good section on what to look for](https://laravel.com/docs/13.x/octane#dependency-injection-and-octane).
>
> It's worth the work, though. Your tests get faster now, and if you ever do want to run Octane in production, your code will be a lot closer to ready.

> [!NOTE]
> You'll need Laravel 13. The trait will be in the next release of Octane after 2.28.0, and you can use `2.x-dev` until then. Also keep in mind that if a test changes static state, it can still leak into the next test.

### If you can't do that yet

Laravel also has traits that keep the slow parts of the boot in memory after the first test. The config and routes ones have been around for a while (shout-out to [@cosmastech](https://x.com/cosmastech)), and I added the ones for commands and events in Laravel 13.49:

```php
abstract class TestCase extends BaseTestCase
{
    use WithCachedConfig;
    use WithCachedRoutes;
    use WithCachedCommands;
    use WithCachedEvents;
}
```

## Keep your database connections open

Laravel closes its database connections after every test and opens new ones for the next. Each connection to Postgres took us about 8 ms, a lot of it checking the password, and every test was opening three.

Your tests roll everything back anyway, so there's no reason they can't share a connection. I opened [a pull request](https://github.com/laravel/framework/pull/63162) that adds a trait for it:

```php
abstract class TestCase extends BaseTestCase
{
    use RefreshDatabase;
    use WithCachedConnections;

    // Only if you use more than your default connection
    protected array $connectionsToTransact = ['pgsql', 'reporting'];
}
```

In a new Laravel app on Postgres, that took 500 small tests from 10.2 seconds to 3.5 seconds. Even without a password, it went from 6.8 seconds to 3.4. It doesn't help as much on MySQL, and it doesn't make a difference on SQLite.

> [!TIP] If you're on MySQL
> MySQL waits on the disk at the end of every transaction, even the ones your tests roll back. Setting `innodb_flush_log_at_trx_commit = 2` gets rid of most of that. Only do this on a database you use for testing, since you can lose data if the machine crashes.

> [!NOTE]
> This only works with `RefreshDatabase` or `DatabaseTransactions`, since those are the ones that roll your tests back. The pull request also hasn't been merged yet, so the trait could still change. For now, you can do about the same thing yourself.

<details>
<summary>How to do it without the trait</summary>

Make the connections persistent in your test case:

```php
protected function setUpTraits(): array
{
    // The connections Laravel wraps in a transaction for each test
    foreach ($this->connectionsToTransact() as $name) {
        $name ??= config('database.default');
        $options = "database.connections.{$name}.options";

        config()->set($options . '.' . PDO::ATTR_PERSISTENT, true);
    }

    return parent::setUpTraits();
}
```

Don't do this in `.env`. In production with PHP-FPM, a request that dies halfway through a transaction can leave it open for whoever gets that connection next.

</details>

## Move what you can to unit tests

Everybody has their own idea of what makes something a unit test or a feature test. The way I think about it is whether the test needs the full application. If it needs the database, a request, or anything else that Laravel has to boot for, it's a feature test. If you've got a class that just takes some values and does some logic, it can be a unit test.

I was curious how much that still matters now that we only boot the application once, so I timed 1,000 empty tests of each kind:

Table: One empty test, with the application already booted

|                            | Time per test |
| -------------------------- | ------------: |
| Plain PHPUnit test case    |       0.11 ms |
| Unit test with a container |   **0.16 ms** |
| Feature test               |    **1.3 ms** |

So a unit test is still about 8 times faster. If you're booting the application for every test, the gap is a lot bigger. Our feature tests took 4.9 ms that way after all of my other fixes, and 99 ms before them. You'll notice it when you're working on one test, too. Running a single unit test from the command line takes about 0.3 seconds, compared to about 0.6 seconds for a feature test.

### Give your unit tests a container

Our unit tests used to extend PHPUnit's test case, so you couldn't resolve anything out of the container. If a class had dependencies in its constructor, you had to build them all by hand, and at that point it's easier to just write a feature test.

You don't need the whole application to fix that, though. The container is really lightweight by itself, so I made a test case that has one. It gives each test a new container with an empty config, and cleans up when the test is done:

<details>
<summary>The full <code>UnitTestCase</code></summary>

```php
namespace Tests;

use Carbon\CarbonImmutable;
use Illuminate\Config\Repository;
use Illuminate\Container\Container;
use Illuminate\Foundation\Testing\Concerns\InteractsWithContainer;
use Illuminate\Support\Facades\Facade;
use PHPUnit\Framework\TestCase as BaseTestCase;

abstract class UnitTestCase extends BaseTestCase
{
    use InteractsWithContainer;

    protected Container $app;

    protected function setUp(): void
    {
        parent::setUp();

        Container::setInstance($this->app = new Container());

        Facade::clearResolvedInstances();
        Facade::setFacadeApplication($this->app);

        $this->instance('config', new Repository());
    }

    protected function tearDown(): void
    {
        CarbonImmutable::setTestNow();

        Facade::clearResolvedInstances();
        Facade::setFacadeApplication(null);

        Container::setInstance(null);

        parent::tearDown();
    }
}
```

</details>

Copy that into your `tests` folder, and then tell Pest which tests should use it:

```php
pest()->extend(TestCase::class)->in('Feature');
pest()->extend(UnitTestCase::class)->in('Unit');
```

With that, `now()`, `resolve()` and `config()` all work in your unit tests, and so do the `mock()`, `spy()` and `instance()` helpers from Pest's Laravel plugin, since all they do is put things in the container. You can mock the one dependency you care about and let the container build the rest:

```php
use function Pest\Laravel\mock;

it('uses the tax rate for the state', function (): void {
    mock(TaxRates::class)
        ->expects('rateFor')->with('TX')->andReturn(0.08);

    expect(resolve(TaxCalculator::class)->taxOn(100, 'TX'))->toBe(8.0);
});

it('adds the payment terms to the invoice date', function (): void {
    config(['invoices.days_to_pay' => 30]);

    expect(resolve(DueDate::class)->for('2026-01-01'))
        ->toBe('2026-01-31');
});
```

The first one took 0.2 ms as a unit test and 1.4 ms as a feature test.

> [!IMPORTANT] The config starts out empty
> `config()` works, but it doesn't load any of your config files. If the code you're testing reads a config value, you have to set it in the test like the second one does. Otherwise it'll just get `null`.

### Finding tests to move

I moved about 470 test cases over, mostly parsers, formatters and enums with some logic in them. Here's what I'd look for:

- **Classes that just take something in and give something back.** Calculations, parsers, formatters and string helpers are the easy ones, so start there.
- **Feature tests that never save a model or make a request.** They're booting the application and opening a transaction for nothing.
- **Tests with big datasets.** Every case pays for the setup again, so moving one test can speed up 50 of them.
- **Files where only some of the tests need the database.** If a class has ten tests and only two of them need it, put the other eight in a unit test. It's fine for a class to have both.

And a few things that make them easier to move:

- **You can use a model without saving it.** If the code only reads from the model, use `forceFill()` to set the attributes and `setRelation()` for anything it's related to. Factories and date casts still need the application.
- **Use a spy for anything you don't care about.** A `spy()` accepts any call and returns something empty, so you don't have to set up every dependency. Just make sure your test isn't only passing because the spy returned nothing.
- **Freeze time with Carbon.** Helpers like `freezeTime()` and `travelTo()` need the application, but `CarbonImmutable::setTestNow()` doesn't.

> [!TIP] Hard to test? It's probably doing too much
> If you have to set up half of your application just to test one method, that class probably has too many jobs. Split it up. Pull the calculation out of the controller, or move the API call into its own class and inject it.
>
> Then you can cover all of the logic with unit tests and mock the parts that talk to something else. You'll only need a feature test or two to show that it all works together. Your code ends up better for it, too, and not just your tests.

### Call your listeners directly

This one was huge for us. Say you have a listener that sends a receipt when an invoice gets paid, as long as the customer wants them:

```php
final class SendReceipt
{
    public function __construct(
        private readonly ReceiptMailer $mailer,
    ) {}

    public function handle(InvoicePaid $event): void
    {
        if ($event->invoice->customer->wants_receipts) {
            $this->mailer->send($event->invoice);
        }
    }
}
```

A lot of our listener tests saved some models and fired the event to get there. You can just create the event yourself and pass it in:

```php
// Before: a feature test
it('sends a receipt when an invoice is paid', function (): void {
    $mailer = spy(ReceiptMailer::class);

    $invoice = Invoice::factory()
        ->for(Customer::factory()->state(['wants_receipts' => true]))
        ->create();

    $invoice->update(['status' => 'paid']);

    $mailer->shouldHaveReceived('send')->once();
});

// After: a unit test
it('sends a receipt when an invoice is paid', function (): void {
    $customer = new Customer()->forceFill(['wants_receipts' => true]);
    $invoice = new Invoice()->setRelation('customer', $customer);

    mock(ReceiptMailer::class)->expects('send')->with($invoice);

    resolve(SendReceipt::class)->handle(new InvoicePaid($invoice));
});
```

The first one saves a customer and an invoice, and then updates the invoice just to get the event to fire. When it does, every other listener on that event runs too, along with whatever queries they make. All of that to check one `if` statement.

The second one doesn't need the database, the application or any other listeners. It's also a better test. If it fails, you know the problem is in `SendReceipt` and not in something else that happened to be listening. And since each case is so cheap, you can test the customer who doesn't want a receipt without thinking twice about it.

You're not testing that the listener is hooked up to the event anymore, but [that's Laravel's job](#testing-the-framework).

Not all of ours could become unit tests, since some listeners really do need the database. They still got a lot faster once they stopped saving models just to fire an event. The listener tests in one of our modules went from 2,791 queries to 742, and from 3.4 seconds to 1.5 seconds.

### Use the cheapest test you can

You've probably seen the testing pyramid before. You want lots of small, fast tests at the bottom and only a few big, slow ones at the top. Here's what each layer costs us in a full run:

Table: Where our ~20k tests spend their time

| Layer           |    Median | Total time |   Tests |
| --------------- | --------: | ---------: | ------: |
| Unit            |      1 ms |       0.2% |   1,123 |
| Feature[^split] |     43 ms |        40% | ~12,200 |
| HTTP[^split]    |     83 ms |        35% |  ~6,000 |
| Browser         | **5.4 s** |    **25%** |      76 |

[^split]: These two are a little rough. I split them up by whether the file makes any requests.

You could run every one of our unit tests in less time than a single browser test. So start at the bottom, and only move up when you have to. If you're only checking that a page loads and has some text on it, you don't need a browser for that.

<details>
<summary>What each layer is for, and how I pick one</summary>

- **Unit tests** check a class by itself, without the application. If a service calculates a price, just call the service. You don't need to go through a route and a controller for every case.
- **Feature tests** use the application and usually the database, but they still call your code directly. You resolve a service or a job, run it, and check what it did.
- **HTTP tests** make a request with something like `get()` or `postJson()`, but there's no real browser involved. Use them for the things a request does, like validation, redirects and what data the page gets. One or two per endpoint is usually plenty.
- **Browser tests** open the page in a real browser and click around. Save them for things like JavaScript, drag and drop, a form with several steps, or comparing screenshots.

You don't need to test the same thing at every layer, either. If your unit tests cover all the ways a discount can be calculated, the browser test only has to show that somebody can apply one and check out.

Ours isn't really shaped like a pyramid, and I think that's pretty normal for a Laravel app. A lot of real code queries the database, dispatches jobs or fires events. By the time you've mocked all of that, you're mostly testing your mocks. Just move the ones you can, and don't feel bad about the rest.

</details>

## Stop redoing the same work

A lot of my other fixes came from asking whether something could even change while the tests were running. If it can't, you only need to do it once per process.

- **Finding classes and modules.** We were searching the filesystem for these on every boot. If you forgot to run `artisan optimize` first, the tests for one module took 285 seconds instead of 97 seconds.
- **Registering macros.** Two packages were adding a few hundred macros to Carbon on every boot. Carbon stores those in static properties, so they were still there from the first test.
- **Loading permissions.** We loaded every permission from the database and defined about 620 gates on every boot. Now there's a single `Gate::before()` that loads them the first time something needs one.
- **Warming caches.** One helper cached an entire table just to look up a single row. That works great in production, but the cache starts out empty in every test, so it was adding 27 ms to a third of them. Now it just queries for the row.

### Keep cached values in a static property

One of the most useful things I did was also one of the simplest. We have plenty of services that read something from the cache, and in production that's backed by Redis, so it's fast. Most test suites use the `array` cache driver, though, and that gets thrown away after every test. So every test starts with an empty cache and has to go look everything up again.

If it's something that doesn't change while the process is running, you can keep it in a static property on the class too:

```php
final class TableColumns
{
    /** @var array<string, list<string>> */
    private static array $columns = [];

    public function get(string $table): array
    {
        return self::$columns[$table] ??= Cache::rememberForever(
            "columns:{$table}",
            fn () => Schema::getColumnListing($table),
        );
    }

    public static function flushState(): void
    {
        self::$columns = [];
    }
}
```

The first test that needs a table's columns looks them up, and every test after that in the same process already has them. It works the same way in a queue worker or under Octane, where it saves you a trip to Redis as well.

The `flushState()` method is there for when the data does change. You can call it after a migration, or in the `tearDown()` of a test that messes with it. Laravel uses the same name for this on a lot of its own classes.

> [!WARNING] Be careful what you keep
> Only do this with things that are the same for everybody and don't change while the process is running. If you keep the current user or a setting that somebody can edit, a queue worker will keep using the old value until it restarts. Watch out for empty results, too.

## Speed up your hot paths

Not everything I fixed was in the tests. Your tests run your middleware, your service providers and your model events thousands of times, so if something in there is slow, you're paying for it over and over. Booting the application once hides some of that, but it doesn't help with code that runs on every request, every query or every save.

These are a few that I fixed in the app itself:

- **Permission checks.** A callback that runs before every check was doing its slow work first and only then looking to see if anybody was logged in. Swapping the order made each check 15 to 20% faster, and some of our pages do hundreds of them.
- **Dates on models.** Every date we read or wrote went through a Carbon mixin to change its timezone, which took 25 µs. Calling `setTimezone()` directly takes less than 1 µs.
- **Saving a customer.** We were recalculating things that the save couldn't have changed. Checking for that first got rid of four queries on most saves.

A profile of your test suite is a pretty good way to find these, since it shows you what your app does the most. Your users get the benefit too, even if it's only a little on each request.

## Don't render what you don't check

When a feature test requests a page, it usually gets the whole thing, including the menus, the layout, the asset tags and all of the deferred data. Then it checks one value and throws the rest away.

- **Menus.** Building the navigation and checking permissions on every item took about 20% of each page request. We leave it out now unless a test asks for it.
- **Layouts.** The layout was 13 ms of a 46 ms page, and our tests only wanted the Inertia data in the middle of it. They now use a root view that just contains `@inertia`.
- **Vite tags.** You can turn these off by calling `withoutVite()` in your test case.
- **Deferred props.** One test file loaded every widget on a dashboard to check just one of them. Loading only the one it needed took that file from 26.6 seconds to 13.7 seconds.
- **PDFs.** Every time a test saved an invoice, we ran `wkhtmltopdf` for a quarter of a second, and hardly any tests ever looked at the PDF. Faking it took one module from 97 seconds to 31 seconds.

I'd fake this stuff by default and have the few tests that need the real thing ask for it. Ours call `withRealPdfs()`.

> [!TIP] Don't run other programs in your tests
> If your code calls `exec()` or `shell_exec()`, your tests are going to run that program for real. Use Laravel's [`Process` facade](https://laravel.com/docs/13.x/processes#testing) instead. Then you can fake it and still check that you passed the right arguments:
>
> ```php
> Process::fake();
>
> $invoice->savePdf();
>
> Process::assertRan(
>     fn ($process) => in_array('--orientation', $process->command),
> );
> ```
>
> Keep a test or two that run the real program, right around the class that calls it. Everything else can use the fake. If your code reads the file afterwards, have your fake create one.

## Create fewer records

Whatever your factories do by default, they do in every test that uses them. Ours had gotten a little carried away. Every user came with a photo, every customer had a logo and three contacts, and every order had somewhere between 3 and 10 line items.

- **Create one child record by default,** or two if you need more than one. Don't use a random number, or you'll end up with tests that are slow some days and fail on others.
- **Move the extras into states,** so a test that needs a photo can ask for one.
- **Keep your `beforeEach()` small.** If only three tests in the file need an order, create it in those three.
- **Use `make()` instead of `create()`** when nothing's going to query for the record.
- **Don't overdo it on filters.** One record that matches and one that doesn't will usually do it.

## Combine related tests

It's really common to end up with a bunch of tests that all make the same request, and each one checks a different part of the response:

```php
it('shows the invoice number', function (): void {
    $invoice = Invoice::factory()->create();

    get(route('invoices.show', $invoice))
        ->assertInertia(fn (Assert $page) => $page
            ->where('invoice.number', $invoice->number));
});

it('shows the customer', function (): void {
    $invoice = Invoice::factory()->create();

    get(route('invoices.show', $invoice))
        ->assertInertia(fn (Assert $page) => $page
            ->where('invoice.customer.name', $invoice->customer->name));
});

it('lets you pay an open invoice', function (): void {
    $invoice = Invoice::factory()->create();

    get(route('invoices.show', $invoice))
        ->assertInertia(fn (Assert $page) => $page
            ->where('canPay', true));
});
```

That's three invoices, three customers and three page loads to look at one page. You can make the request once and check all of it:

```php
it('shows an open invoice', function (): void {
    $invoice = Invoice::factory()->create();

    get(route('invoices.show', $invoice))
        ->assertInertia(fn (Assert $page) => $page
            ->where('invoice.number', $invoice->number)
            ->where('invoice.customer.name', $invoice->customer->name)
            ->where('canPay', true));
});
```

It's a third of the work, and it's easier to read too. If something breaks, the failure still tells you which value was wrong.

You can do the same thing when several tests need the same records but each one checks a different case:

```php
it('charges a late fee only on overdue invoices', function (): void {
    $customer = Customer::factory()->create();

    $cases = ['overdue' => true, 'open' => false, 'paid' => false];

    foreach ($cases as $status => $charged) {
        $invoice = Invoice::factory()
            ->for($customer)
            ->{$status}()
            ->create();

        expect($invoice->hasLateFee())->toBe($charged, $status);
    }
});
```

Passing the case name as the second argument means you can still tell which one failed. Either way, break the code on purpose after you combine tests and make sure the new one catches it.

Just don't get carried away and cram everything into one giant test. If two tests aren't really about the same thing, leave them alone.

I wouldn't go convert all of your datasets into loops, though. I looked into it for our suite, and doing every single one would've saved about 5%. It's only worth it where the setup is expensive.

## Don't truncate tables

We had a test that took 1.5 seconds because it called `truncate()` to clear out some seeded rows.

Truncating sounds cheap, but Postgres has to lock the table and create new files for it and all of its indexes. Laravel also adds `CASCADE`, so clearing two of our tables ended up truncating 58 others. Then the test finished and rolled the whole thing back.

If you can, write the test so it only looks at the records it created, and then it doesn't matter what else is in the table. If the table really does need to be empty, delete the rows instead. That got the same test down to 0.1 seconds.

<details>
<summary>The helper we use to delete the rows</summary>

A plain `delete()` won't work if other tables have foreign keys to those rows. This finds every table that references the ones you pass in and empties those too, just like `CASCADE` would:

```php
function deleteAllRows(string ...$tables): void
{
    $tables = array_map(
        fn ($table) => class_exists($table)
            ? new $table()->getTable()
            : $table,
        $tables,
    );

    $related = DB::select(<<<'SQL'
        WITH RECURSIVE related(oid) AS (
            SELECT oid FROM pg_class
            WHERE relname = ANY(?)
            AND relnamespace = 'public'::regnamespace
            UNION
            SELECT con.conrelid FROM pg_constraint con
            JOIN related ON con.confrelid = related.oid
            WHERE con.contype = 'f'
        )
        SELECT relname FROM pg_class
        WHERE oid IN (SELECT oid FROM related)
        SQL, ['{' . implode(',', $tables) . '}']);

    DB::statement('SET LOCAL session_replication_role = replica');

    foreach ($related as $table) {
        DB::table($table->relname)->delete();
    }

    DB::statement('SET LOCAL session_replication_role = origin');
}
```

Then you can call `deleteAllRows(Invoice::class, Payment::class)` in your test, or pass in the table names. The `session_replication_role` part turns off the foreign key checks so the order doesn't matter, and your testing database user usually has to be a superuser to change it. This only works on Postgres, and only inside a transaction.

</details>

### Check which database trait you're using

Rebuilding the whole database for every test would be terrible, but it's easy to do that without realizing it. Laravel has a few traits for resetting the database between tests:

- **`DatabaseTransactions`** wraps each test in a transaction and rolls it back. It doesn't set anything up, so the database has to be ready before the tests start.
- **`RefreshDatabase`** does the same thing, but it also rebuilds the database at the start of every run, once for each process. It works with SQLite too, even in memory.
- **`DatabaseTruncation`** runs your migrations once, then empties the tables between tests, and seeds them again if you've turned that on.
- **`DatabaseMigrations`** drops everything and runs all of your migrations again for every single test.

Save those last two for tests that can't run inside a transaction. If your whole suite uses one of them, start there.

We use `DatabaseTransactions`, and I think it's the best one if your database takes a while to set up. We have one testing database that's already been migrated and seeded, and each process gets [its own copy](#check-what-runs-before-the-first-test). Most of the time nothing in it has changed since your last run, especially locally, so there's nothing to wait on. When something does change, you reset that one database, everybody gets a new copy, and you're done.

If you can run your tests on SQLite, that's great. We use features that only Postgres has, so we have to test on Postgres.

## Don't sleep in your tests

A test that sleeps is just sitting there doing nothing. If you're waiting for something to expire, move the clock instead:

```diff
  Cache::put('code', '1234', 60);

- sleep(61);
+ $this->travel(61)->seconds();

  expect(Cache::get('code'))->toBeNull();
```

Your code might be sleeping too, like when it retries a failed request. [@jackbayliss1996](https://x.com/jackbayliss1996) just added [`Sleep::preventStraySleeping()`](https://github.com/laravel/framework/pull/62987) in Laravel 13.49, which makes your tests fail when that happens. I turned it on for ours and found out that **every failed login was waiting 200 ms**. It only catches Laravel's `Sleep` class, though, not PHP's own `sleep()`.

### Browser tests already wait for you

If you put `wait(1)` in a browser test, you're always going to wait that full second, and the test will still fail whenever the page takes two. Pest's browser assertions already keep retrying until they pass, so just check for whatever you were waiting on:

```diff
  visit(route('invoices.show', $invoice))
      ->press('Send')
-     ->wait(1)
      ->assertSee('Invoice sent');
```

The one to watch out for is `script()`. It just reads a value and doesn't retry, so check that the page is ready first:

```diff
  $page->press('Edit');
- $page->wait(1);
+ $page->assertPresent('.editor');

  $text = $page->script('document.querySelector(".editor").innerText');
```

Before you fix one of these, though, check that it [needs a browser at all](#use-the-cheapest-test-you-can).

## Check what runs before the first test

Pest doesn't start its timer until the suite is loaded, so anything slow that happens before then won't show up in the duration. With 16 processes, **we were waiting four minutes for the first test to run**, and Pest never mentioned it.

For us, it was the databases. Laravel creates one for each process and runs your migrations, but our tests need seeded data, too. So in round one, I started copying our seeded database for each process instead. Postgres can make a copy in about a third of a second, but I was also dropping the old copies on every run, and each of those took anywhere from 4 to 25 seconds.

Our tests all roll back, though, so the copies are still clean when the run is over. There's no reason to replace them unless the seeded database has changed. Reusing them took a full run from 9:25 to 6:24.

<details>
<summary>The service provider that copies the database</summary>

This is a shorter version of ours. Whenever you migrate or seed the testing database, it leaves a new comment on it. Each copy gets the same comment, so if they still match, there's nothing to do:

```php
namespace App\Providers;

use Illuminate\Database\Connection;
use Illuminate\Database\Events\MigrationsEnded;
use Illuminate\Database\Events\SchemaLoaded;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\ParallelTesting;
use Illuminate\Support\ServiceProvider;
use Illuminate\Support\Str;

class ParallelTestingServiceProvider extends ServiceProvider
{
    public function boot(): void
    {
        if (! $this->app->environment('testing')) {
            return;
        }

        Event::listen(
            [MigrationsEnded::class, SchemaLoaded::class],
            $this->markAsChanged(...),
        );

        if ($this->app->runningConsoleCommand('db:seed')) {
            $this->app->terminating($this->markAsChanged(...));
        }

        ParallelTesting::setUpProcess($this->copyDatabase(...));
    }

    /** Leave a new comment on the seeded database. */
    private function markAsChanged(): void
    {
        // Ignore the workers, and tests that run a migration
        if (ParallelTesting::token() || DB::transactionLevel()) {
            return;
        }

        $this->comment(
            DB::connection(),
            DB::getDatabaseName(),
            (string) Str::uuid(),
        );
    }

    /** Copy the seeded database, unless it hasn't changed. */
    private function copyDatabase(int|string $token): void
    {
        $config = DB::connection()->getConfig();
        $seeded = $config['database'];
        $copy = "{$seeded}_test_{$token}";

        // Postgres can't copy a database that's in use
        DB::purge();

        $db = DB::connectUsing(
            'copy-database',
            [...$config, 'database' => 'postgres'],
            force: true,
        );

        $mark = $this->mark($db, $seeded);

        if ($mark === null || $mark !== $this->mark($db, $copy)) {
            $db->statement(<<<SQL
                DROP DATABASE IF EXISTS "{$copy}" WITH (FORCE)
                SQL);
            $db->statement(<<<SQL
                CREATE DATABASE "{$copy}" TEMPLATE "{$seeded}"
                SQL);

            if ($mark !== null) {
                $this->comment($db, $copy, $mark);
            }
        }

        DB::purge('copy-database');
    }

    private function mark(Connection $db, string $name): ?string
    {
        return $db->scalar(<<<'SQL'
            SELECT shobj_description(oid, 'pg_database')
            FROM pg_database WHERE datname = ?
            SQL, [$name]);
    }

    private function comment(
        Connection $db,
        string $database,
        string $mark,
    ): void {
        $db->statement(<<<SQL
            COMMENT ON DATABASE "{$database}" IS '{$mark}'
            SQL);
    }
}
```

Add it to `bootstrap/providers.php`, and then set up the database once:

```bash
php artisan migrate:fresh --seed --env=testing
```

This only works on Postgres, and your tests should use `DatabaseTransactions`. If you change the seeded database by hand, seed it again so the copies get replaced.

</details>

> [!IMPORTANT]
> If you reuse your databases, watch out for tests that commit, because those rows will still be there on the next run. We fail any test that ends its own transaction, and Laravel 14 will [do that for you](https://github.com/laravel/framework/pull/63063).

## What I sent upstream

Some of what I found wasn't our code at all. Rather than keep a pile of workarounds in our app, I sent those fixes to the packages they belonged in so everybody gets them. As of this writing, 23 have been merged across Laravel, Octane, Passport, Carbon and Pest.

<details>
<summary>8 that help any test suite</summary>

Table: Merged, and useful in any test suite

| Pull request                                                                       | What it does                                                                                  | Measured                               |
| ---------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- | -------------------------------------- |
| [octane#1209](https://github.com/laravel/octane/pull/1209)                         | Boots the application once for all tests                                                      | 63% less time in a new app             |
| [framework#63065](https://github.com/laravel/framework/pull/63065)                 | `WithCachedCommands`: finds commands once                                                     | 680 → 48 µs per kernel                 |
| [framework#63070](https://github.com/laravel/framework/pull/63070)                 | `WithCachedEvents`: finds listeners once                                                      | 296 → 8 µs per application             |
| [framework#63077](https://github.com/laravel/framework/pull/63077)                 | Checks that a parallel worker's database exists once, not before every test                   | 18,352 fewer queries a run             |
| [framework#63063](https://github.com/laravel/framework/pull/63063)                 | Fails a test that ends its own transaction (Laravel 14)                                       |                                        |
| [framework#63087](https://github.com/laravel/framework/pull/63087)                 | Gives children made with a factory's `has()` their parent, if the relation uses `chaperone()` | One less query per child that reads it |
| [framework#63088](https://github.com/laravel/framework/pull/63088)                 | Does the same for `for()` (Laravel 14)                                                        | One less query per child that reads it |
| [pest-plugin-browser#355](https://github.com/pestphp/pest-plugin-browser/pull/355) | Pauses between retries of a browser assertion                                                 | Half the CPU time in its own suite     |

</details>

<details>
<summary>12 more that help outside of tests too</summary>

Table: Merged, and useful outside tests too

| Pull request                                                       | What it does                                                        | Measured                         |
| ------------------------------------------------------------------ | ------------------------------------------------------------------- | -------------------------------- |
| [framework#63032](https://github.com/laravel/framework/pull/63032) | Remembers a model's trait methods when it boots again               | 48 → 22 ms for 52 models         |
| [framework#63064](https://github.com/laravel/framework/pull/63064) | Remembers a model's class attributes when it boots again            | 435 → 282 µs for four models     |
| [framework#63073](https://github.com/laravel/framework/pull/63073) | Doesn't build an extra model to register no observers               | One less model per boot          |
| [framework#63074](https://github.com/laravel/framework/pull/63074) | Skips the ignored timestamps check when nothing ignores them        | About half the time per call     |
| [framework#63062](https://github.com/laravel/framework/pull/63062) | Remembers which `beforeResolving()` callbacks apply                 | 0.53 → 0.18 µs per resolution    |
| [framework#63071](https://github.com/laravel/framework/pull/63071) | Remembers which `resolving()` callbacks apply                       | 2.6 → 1.3 µs per object          |
| [framework#63075](https://github.com/laravel/framework/pull/63075) | Doesn't build middleware a second time just to see if it terminates | 0.51 → 0.11 ms per page          |
| [framework#63076](https://github.com/laravel/framework/pull/63076) | Returns `#[Refreshes]` columns from the insert                      | About 37,000 fewer queries a run |
| [framework#63101](https://github.com/laravel/framework/pull/63101) | Returns them from the update too                                    | About 5,900 fewer queries a run  |
| [framework#63111](https://github.com/laravel/framework/pull/63111) | Adds setters for moving services to another application             |                                  |
| [passport#1976](https://github.com/laravel/passport/pull/1976)     | Reads the public key only when there is a token to check            | 80 → 8 µs per guard              |
| [carbon#212](https://github.com/CarbonPHP/carbon/pull/212)         | Copies dates faster for mixins and `instance()`                     | About 30% less per mixin call    |

</details>

<details>
<summary>3 fixes for Pest's Rector rules</summary>

These rules could change what a test was checking when they rewrote it.

Table: Merged into Pest's Rector plugin

| Pull request                                                                   | What it does                                                           |
| ------------------------------------------------------------------------------ | ---------------------------------------------------------------------- |
| [pest-plugin-rector#40](https://github.com/pestphp/pest-plugin-rector/pull/40) | Leaves Eloquent's `only()` alone instead of removing it                |
| [pest-plugin-rector#41](https://github.com/pestphp/pest-plugin-rector/pull/41) | Keeps every assertion when it turns a list of them into a `sequence()` |
| [pest-plugin-rector#42](https://github.com/pestphp/pest-plugin-rector/pull/42) | Leaves loops with chained expectations to the rule that handles them   |

</details>

<details>
<summary>5 that were still open when I published this</summary>

Table: Not merged when I published this

| Pull request                                                                        | What it does                                                                       | Measured                                  |
| ----------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- | ----------------------------------------- |
| [framework#63162](https://github.com/laravel/framework/pull/63162)                  | `WithCachedConnections`: keeps database connections open between tests             | 10.21 → 3.48 s for 500 tests on Postgres  |
| [modular#150](https://github.com/InterNACHI/modular/pull/150)                       | Can remember the modules it finds instead of looking for them in every test        | 35 → 7 ms per application with 25 modules |
| [bypass-finals#85](https://github.com/dg/bypass-finals/pull/85)                     | Leaves OPcache on when it's safe to                                                | About 2% of test CPU time                 |
| [laravel-impersonate#244](https://github.com/404labfr/laravel-impersonate/pull/244) | Respects your login timebox setting, so failed logins don't have to sleep in tests | 203 → 8.5 ms per failed login             |
| [pest#2147](https://github.com/pestphp/pest/pull/2147)                              | Records test impact analysis during a coverage run                                 | One CI run instead of two                 |

</details>

They didn't all make it. Laravel closed [two](https://github.com/laravel/framework/pull/63066) of [them](https://github.com/laravel/framework/pull/63072), Scout closed [one](https://github.com/laravel/scout/pull/1035), and I tried the same idea in both [ParaTest](https://github.com/paratestphp/paratest/pull/1186) and [Pest](https://github.com/pestphp/pest/pull/2142) without any luck. That's fair, since the maintainers are the ones who have to live with the extra code.

## Fix the root cause

Before all of this, we'd put a lot of band-aids on our CI:

- We kept raising the memory limit, from 14 GiB to 16 GiB and then 20 GiB.
- We reserved CPUs for the test job, so the other jobs couldn't slow it down.
- We gave our browser tests up to 90 seconds for every step, because the pages took so long to load.
- We ran code coverage on fewer and fewer merge requests, until we weren't running it on them at all.

They all made sense at the time, and they got our pipelines passing again. But none of them fixed why the tests were so slow, so before long we'd be back in there adjusting something else.

The memory is a good example. We gave the job more of it, and then we started restarting the workers every 25 files to keep it under control. The real problem was that one of our testing packages was keeping every file it loaded in memory. Once that was fixed, we didn't need the extra memory anymore. But we left the restarts in, and they were making the coverage job take 18:46 instead of 9:30.

That wasn't the only one we forgot about, either. Back in 2022, we started forcing garbage collection after every test because of a different memory leak. Taking that out made the tests 7% faster, and they didn't use any more memory. So if you have old workarounds like these, try taking them out and see if you still need them.

More hardware can be a band-aid, too. We run our own cluster, so sharding doesn't give us any more compute. It just splits up what we already have. If you're using something like GitHub Actions, then sharding or a bigger machine probably will make your tests finish sooner. But you're still doing all of the same wasted work, just on more CPUs, and you're usually paying for them. Get rid of the wasted work first, and you might find out you don't need the extra shards or the bigger machine at all.

## Be picky about new tests

None of this lasts if you go right back to adding tests the way you did before. You'll just wind up in the same spot, waiting on a bunch of tests for things that don't matter.

So really scrutinize the tests that come in with your merge requests. It's easy to see that a change has tests, think "great, it's tested", and move on. Look at what they're actually checking. A test has to earn its spot in your suite, because you're going to run it on every push from now on.

If you have an AI reviewer, have it look at the tests too. Here's something you can add to its instructions:

<details>
<summary>The prompt for your reviewer</summary>

```md
Review the tests in this change as carefully as the code.

For each new test, ask:

- What bug would make this fail? If the only answer is that
  somebody changed the code on purpose, suggest deleting it.
- Is it testing our logic, or Laravel, a package or a constant?
- Is it only checking a permission you can see on the route or
  controller? Keep it if it protects something sensitive.
- Does another test already cover this? Name it.
- Could it be a unit test? Does it really need a request or a
  browser?
- Does it fire an event just to test a listener? Call it
  directly.
- Could it be combined with a test that makes the same request?
- Does it create records or load data that it never checks?
- Does beforeEach() or a factory create more than the tests
  need, or a random number of records?
- Does it sleep, wait, truncate a table, run another program or
  make a real HTTP request?
- Are there assertions that a later one already covers? Keep a
  null check if the later ones would also pass on null.

For each problem, say what to change and why. If the tests are
fine, don't make something up.

Don't ask for a test just because a change doesn't have one.
Only ask when there's logic that could really be wrong.
```

</details>

## Start with one empty test

I know this is a lot, but you don't have to do all of it, and you definitely don't have to do it all at once. You don't need to be stuck at 24 minutes for it to be worth doing, either. If you can get a five-minute suite down to two, you'll notice it every time you run your tests.

There wasn't one big trick that got us here. It took nine rounds, and a lot of what I fixed was easy to miss because no single test looked that bad. It was just a bunch of small, wasteful things that we were doing 20k times.

It also changes how you work. When your tests take 24 minutes, you push your branch, go do something else, and hope that nothing broke. When they take less than two, you can just run them and find out while you still remember what you changed.

So [start with that empty test](#profile-an-empty-test) and see what it's doing. Fix the first thing that looks silly, run it again, and keep going. You'll probably be surprised by how much you find.

const codeSpan = /`([^`]+)`/g;

export const plainText = (value: string) => value.replace(codeSpan, "$1");

export const splitCode = (value: string) =>
  value.split(codeSpan).map((text, index) => ({ text, code: index % 2 === 1 }));

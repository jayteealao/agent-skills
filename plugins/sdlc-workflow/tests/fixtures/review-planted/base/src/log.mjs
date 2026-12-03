// The log of the app. Debug lines are off unless DEBUG is set.
const on = Boolean(process.env.DEBUG);

export const log = {
  debug: (msg) => { if (on) console.error(`debug: ${msg}`); },
  info: (msg) => console.error(`info: ${msg}`),
  warn: (msg) => console.error(`warn: ${msg}`),
  error: (msg) => console.error(`error: ${msg}`),
};

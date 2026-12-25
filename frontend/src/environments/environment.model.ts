/** Settings that differ between builds. They end up in the browser, so never put secrets here. */
export interface Environment {
  /** Starts with a slash: the API must share our origin, or its strict cookie is not sent. */
  readonly apiUrl: `/${string}`;
  readonly hubUrl: `/${string}`;
  /** How long an ordinary request may take, in milliseconds. */
  readonly requestTimeout: number;
  /** Prints problems of the live connection in the console. */
  readonly logLiveConnection: boolean;
}

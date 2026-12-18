const inVersionDir = /\/v\d+[^/]*\/$/.test(new URL("./", import.meta.url).pathname);
export const BASE = new URL(inVersionDir ? "../" : "./", import.meta.url).href;

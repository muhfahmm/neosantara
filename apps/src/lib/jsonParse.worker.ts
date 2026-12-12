interface JsonParseResponse {
  ok: boolean;
  value?: unknown;
  error?: string;
}

self.onmessage = (event: MessageEvent<string>) => {
  try {
    const response: JsonParseResponse = { ok: true, value: JSON.parse(event.data) };
    self.postMessage(response);
  } catch (error) {
    const response: JsonParseResponse = {
      ok: false,
      error: error instanceof Error ? error.message : String(error),
    };
    self.postMessage(response);
  }
};

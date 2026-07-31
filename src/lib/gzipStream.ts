export async function inspectGzipStream(
  source: ReadableStream<Uint8Array>,
): Promise<{ stream: ReadableStream<Uint8Array>; isGzip: boolean }> {
  const reader = source.getReader();
  const initialChunks: Uint8Array[] = [];
  let initialBytes = 0;
  let sourceDone = false;

  while (initialBytes < 2 && !sourceDone) {
    const result = await reader.read();
    sourceDone = result.done;
    if (result.value?.byteLength) {
      initialChunks.push(result.value);
      initialBytes += result.value.byteLength;
    }
  }

  const magicBytes: number[] = [];
  for (const chunk of initialChunks) {
    for (const byte of chunk) {
      magicBytes.push(byte);
      if (magicBytes.length === 2) break;
    }
    if (magicBytes.length === 2) break;
  }

  let replayIndex = 0;
  const stream = new ReadableStream<Uint8Array>({
    async pull(controller) {
      if (replayIndex < initialChunks.length) {
        controller.enqueue(initialChunks[replayIndex]);
        replayIndex += 1;
        return;
      }
      if (sourceDone) {
        controller.close();
        return;
      }

      try {
        const result = await reader.read();
        sourceDone = result.done;
        if (result.value?.byteLength) controller.enqueue(result.value);
        if (sourceDone) controller.close();
      } catch (error) {
        controller.error(error);
      }
    },
    cancel(reason) {
      return reader.cancel(reason);
    },
  });

  return {
    stream,
    isGzip: magicBytes[0] === 0x1f && magicBytes[1] === 0x8b,
  };
}

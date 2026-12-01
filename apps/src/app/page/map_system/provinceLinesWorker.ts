interface ProvinceWorkerRequest {
  url: string;
  maxCoordinatePositions: number;
}

type ProvinceWorkerResponse =
  | { type: 'chunk'; geojson: string }
  | { type: 'complete' }
  | { type: 'error'; message: string };

interface WorkerScope {
  addEventListener(
    type: 'message',
    listener: (event: MessageEvent<ProvinceWorkerRequest>) => void,
  ): void;
  postMessage(message: ProvinceWorkerResponse): void;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function countCoordinatePositions(value: unknown): number {
  if (!Array.isArray(value)) return 0;
  if (value.length >= 2 && typeof value[0] === 'number' && typeof value[1] === 'number') {
    return 1;
  }
  return value.reduce<number>(
    (total, child) => total + countCoordinatePositions(child),
    0,
  );
}

function getFeaturePositionCount(feature: unknown): number {
  if (!isRecord(feature) || !isRecord(feature.geometry)) return 0;
  return countCoordinatePositions(feature.geometry.coordinates);
}

const workerScope = self as unknown as WorkerScope;

workerScope.addEventListener('message', event => {
  void (async () => {
    try {
      const { url, maxCoordinatePositions } = event.data;
      const response = await fetch(url, { cache: 'force-cache' });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status} while loading province boundaries.`);
      }

      const payload: unknown = await response.json();
      const features = isRecord(payload) ? payload.features : null;
      if (!Array.isArray(features)) {
        throw new Error('Province-boundary data has no feature list.');
      }

      let chunk: unknown[] = [];
      let chunkPositions = 0;
      const sendChunk = () => {
        if (chunk.length === 0) return;
        workerScope.postMessage({
          type: 'chunk',
          geojson: JSON.stringify({ type: 'FeatureCollection', features: chunk }),
        });
        chunk = [];
        chunkPositions = 0;
      };

      for (const feature of features) {
        const featurePositions = getFeaturePositionCount(feature);
        if (
          chunk.length > 0 &&
          chunkPositions + featurePositions > maxCoordinatePositions
        ) {
          sendChunk();
        }
        chunk.push(feature);
        chunkPositions += featurePositions;
      }

      sendChunk();
      workerScope.postMessage({ type: 'complete' });
    } catch (error) {
      workerScope.postMessage({
        type: 'error',
        message: error instanceof Error ? error.message : String(error),
      });
    }
  })();
});

import { cut, dress } from './engine';

self.onmessage = async ({ data: { id, job, args } }) => {
  try {
    self.postMessage({ id, result: await (job === 'cut' ? cut(args) : dress(args)) });
  } catch (e) {
    self.postMessage({ id, error: String(e?.message || e) });
  }
};

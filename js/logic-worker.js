// חישובי ההקרבות רצים ברקע כדי שהלוח לא יקפא בזמן סריקה
importScripts('chess.js', 'brilliant.js');
onmessage = (e) => {
  const { id, fn, args } = e.data;
  try { postMessage({ id, out: Brilliant[fn](...args) }); }
  catch (err) { postMessage({ id, err: String(err) }); }
};

import { parentPort, workerData } from 'node:worker_threads';
import { extractText, getDocumentProxy } from 'unpdf';

// A server-side PDF.js build, with no URL input, external fonts or rendering.
const pdf = await getDocumentProxy(workerData, { useSystemFonts: false, verbosity: 0 });
try {
  if (pdf.numPages > 100) {
    parentPort.postMessage({ error: 'Vui lòng chọn tài liệu tối đa 100 trang.' });
  } else {
    const { text } = await extractText(pdf, { mergePages: false });
    const sourceText = text.join('\n').normalize('NFC').replaceAll('\0', '').trim();
    if (sourceText.length < 20) {
      parentPort.postMessage({ error: 'PDF thiếu văn bản. Với bản quét, hãy nhận dạng chữ trước khi tải lên.' });
    } else if (sourceText.length > 50000) {
      parentPort.postMessage({ error: 'Tài liệu quá dài. Hãy chọn phần cần dùng, tối đa 50.000 ký tự.' });
    } else {
      parentPort.postMessage({ sourceText, pageCount: pdf.numPages });
    }
  }
} finally {
  await pdf.destroy();
}

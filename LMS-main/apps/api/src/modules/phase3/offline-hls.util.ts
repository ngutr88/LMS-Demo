import { AppException } from '../../common/exceptions/app.exception';

export interface OfflinePlaylist {
  index: Buffer;
  segments: Map<string, string>;
}

function invalid(): never {
  throw new AppException('VALIDATION_ERROR', 'Danh sách phát HLS ngoại tuyến không hợp lệ hoặc chưa hỗ trợ.');
}

function linesOf(data: Buffer) {
  const lines = data.toString('utf8').split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  if (lines.shift() !== '#EXTM3U') invalid();
  return lines;
}

// Chỉ nhận tên tệp do worker tạo trong cùng thư mục, không chuyển tiếp URI của nguồn.
export function selectOfflineVariant(data: Buffer): string | null {
  const lines = linesOf(data);
  const streams: { bandwidth: number; name: string }[] = [];
  for (const [i, line] of lines.entries()) {
    if (!line.startsWith('#EXT-X-STREAM-INF:')) continue;
    const bandwidth = Number(/[:,]BANDWIDTH=(\d+)(?:,|$)/.exec(line)?.[1]);
    const name = lines[i + 1];
    if (!bandwidth || !/^[\w-]+\.m3u8$/.test(name)) invalid();
    streams.push({ bandwidth, name });
  }
  return streams.sort((a, b) => a.bandwidth - b.bandwidth)[0]?.name ?? null;
}

export function buildOfflinePlaylist(data: Buffer, durationSeconds: number): OfflinePlaylist {
  const lines = linesOf(data);
  if (lines.pop() !== '#EXT-X-ENDLIST') invalid();
  const segments = new Map<string, string>();
  const body: string[] = [];
  let seconds = 0;
  let target = 0;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^#EXT-X-(VERSION:\d+|TARGETDURATION:\d+|MEDIA-SEQUENCE:\d+|PLAYLIST-TYPE:VOD|INDEPENDENT-SEGMENTS)$/.test(line)) continue;
    const duration = Number(/^#EXTINF:(\d+(?:\.\d+)?),.*$/.exec(line)?.[1]);
    const source = lines[++i];
    if (!duration || duration > 120 || segments.size >= 10000 || !/^[\w-]+\.ts$/.test(source)) invalid();
    const name = 'segment' + String(segments.size).padStart(5, '0') + '.ts';
    segments.set(name, source);
    seconds += duration;
    target = Math.max(target, Math.ceil(duration));
    body.push('#EXTINF:' + duration + ',', name);
  }
  if (!segments.size || Math.abs(seconds - durationSeconds) > 1) invalid();
  const index = Buffer.from([
    '#EXTM3U', '#EXT-X-VERSION:3', '#EXT-X-TARGETDURATION:' + target, '#EXT-X-MEDIA-SEQUENCE:0',
    '#EXT-X-PLAYLIST-TYPE:VOD', ...body, '#EXT-X-ENDLIST', '',
  ].join('\n'));
  return { index, segments };
}

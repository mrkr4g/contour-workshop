function decodeTiff(buffer) {
  const data = new DataView(buffer);
  const marker = data.getUint16(0);
  const little = marker === 0x4949;
  const u16 = offset => data.getUint16(offset, little);
  const u32 = offset => data.getUint32(offset, little);
  if ((!little && marker !== 0x4d4d) || u16(2) !== 42) throw Error('Invalid TIFF header.');
  const directory = u32(4), tags = new Map();
  const count = u16(directory);
  for (let i = 0; i < count; i++) {
    const entry = directory + 2 + 12 * i;
    const type = u16(entry + 2), n = u32(entry + 4);
    if (type !== 3 && type !== 4) continue;
    const size = type === 3 ? 2 : 4;
    const start = n * size <= 4 ? entry + 8 : u32(entry + 8);
    if (start + n * size > buffer.byteLength) throw Error('Truncated TIFF metadata.');
    tags.set(u16(entry), Array.from({length:n}, (_, j) => (type === 3 ? u16 : u32)(start + j * size)));
  }
  const first = (tag, fallback) => tags.get(tag)?.[0] ?? fallback;
  const width = first(256), height = first(257), photo = first(262), channels = first(277,1);
  if (!width || !height || width * height > 40000000) throw Error('Invalid or oversized TIFF dimensions.');
  if (first(259,1)!==1 || first(274,1)!==1 || first(284,1)!==1 ||
      !tags.get(258)?.every(n=>n===8) || !(photo===2 && channels===3 || [0,1].includes(photo) && channels===1))
    throw Error('Use Convert-Scan.ps1 for this TIFF encoding, then load the PNG.');
  const offsets = tags.get(273), sizes = tags.get(279), rows = first(278,height);
  if (!rows || offsets?.length !== Math.ceil(height / rows) || sizes?.length !== offsets.length)
    throw Error('Missing TIFF strip data.');
  const pixels = new Uint8ClampedArray(width * height * 4);
  let out = 0;
  for (let i=0; i<offsets.length; i++) {
    const bytes = Math.min(rows, height-i*rows)*width*channels;
    if (sizes[i]<bytes || offsets[i]+bytes>buffer.byteLength) throw Error('Truncated TIFF pixels.');
    const strip = new Uint8Array(buffer, offsets[i], bytes);
    for (let j=0; j<bytes; j+=channels) {
      const gray = photo===0 ? 255-strip[j] : strip[j];
      pixels[out++] = gray;
      pixels[out++] = channels===3 ? strip[j+1] : gray;
      pixels[out++] = channels===3 ? strip[j+2] : gray;
      pixels[out++] = 255;
    }
  }
  return new ImageData(pixels,width,height);
}
async function loadScan(file) {
  const bytes = await file.arrayBuffer();
  let url, width, height;
  if (/\.tiff?$/i.test(file.name) || file.type==='image/tiff') {
    const pixels = decodeTiff(bytes);
    const canvas = document.createElement('canvas');
    canvas.width = width = pixels.width;
    canvas.height = height = pixels.height;
    canvas.getContext('2d').putImageData(pixels,0,0);
    url = canvas.toDataURL('image/png');
    if(url==='data:,') throw Error('Browser could not render this scan.');
  } else {
    url = await new Promise((resolve,reject)=>{
      const reader = new FileReader();
      reader.onload = ()=>resolve(reader.result);
      reader.onerror = ()=>reject(Error('Could not read scan.'));
      reader.readAsDataURL(file);
    });
    const image = new Image();
    image.src = url;
    await image.decode();
    width = image.naturalWidth;
    height = image.naturalHeight;
  }
  snapshot();
  doc.image = {url,w:width,h:height,x:-origin[0]/scale,y:origin[1]/scale,angle:0,
    scale:Math.min(svg.clientWidth/width,svg.clientHeight/height)/scale};
  $('visible').checked = true;
}

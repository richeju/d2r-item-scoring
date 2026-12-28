'use strict';

// Localise centred lines of blue bonuses. Inventory icons and isolated
// defence / damage numbers must not expand the crop to the full screen.
function findTextBlocks({data, width, height}, {
  strict = false, mixed = false, narrow = false, pale = false, x0 = 0, x1 = width, y0 = 0, y1 = height
} = {}) {
  const ink = new Uint8Array(width * height);
  const minPixels = Math.max(2, Math.floor((x1-x0)*(pale ? 0.03 : narrow ? 0.006 : 0.012)));
  let blueCount = 0;
  const bands = [];
  let band;
  for (let y = y0; y < y1; y++) {
    let count = 0, left = width, right = 0;
    for (let x = x0; x < x1; x++) {
      const index = y * width + x;
      const r = data[4*index], g = data[4*index + 1], b = data[4*index + 2];
      if (mixed) {
        if (Math.max(r,g,b) < 162) continue;
      } else if (narrow) {
        if (b < 125 || b-Math.max(r,g) < 30 || Math.abs(r-g) > 18) continue;
      } else if (pale) {
        if (b < 105 || b-Math.max(r,g) < 22 || Math.abs(r-g) > 65) continue;
      } else {
        if (b < (strict ? 140 : 96) || b-Math.max(r,g) < (strict ? 54 : 26) ||
            Math.abs(r-g) > (strict ? 44 : 40)) continue;
      }
      blueCount++;
      ink[index] = 1;
      count++;
      left = Math.min(left,x);
      right = x+1;
    }
    if (count < minPixels) continue;
    if (!band || band.bottom < y-1) {
      band = {top:y, bottom:y+1, left, right};
      bands.push(band);
    }
    band.left = Math.min(band.left,left);
    band.right = Math.max(band.right,right);
    band.bottom = y+1;
  }

  const blocks = [];
  for (const row of bands) {
    const h = row.bottom - row.top;
    if (h < 4 || h > 135 || row.right - row.left < 3*h) continue;

    // Keep the densest run on a baseline, separated by wide horizontal gaps.
    let run, best;
    for (let x = row.left; x < row.right; x++) {
      let count = 0;
      for (let y = row.top; y < row.bottom; y++) count += ink[y*width + x];
      if (!count) continue;
      if (!run || x - run.right > Math.max(24, h*2.35)) {
        run = {left:x, right:x+1, pixels:0};
      }
      run.right = x+1;
      run.pixels += count;
      if (!best || run.pixels > best.pixels) best = run;
    }
    const w = best.right - best.left;
    if (w < h*3.3 || w > h*90) continue;
    const cx = (best.left + best.right)/2, cy = (row.top + row.bottom)/2;
    const line = {...row, left:best.left, right:best.right, h, w, cx, cy};
    let group;
    for (const block of blocks) {
      const last = block.at(-1), gap = cy - last.cy, size = Math.max(h,last.h);
      const aligned = Math.abs(cx-last.cx) < size*2.4 || Math.abs(best.left-last.left) < size*0.5;
      if (aligned && gap > size*0.9 && gap < size*3.1 &&
          Math.min(h,last.h) > size*0.48 && (!group || block.length > group.length)) {
        group = block;
      }
    }
    if (!group) blocks.push(group = []);
    group.push(line);
  }
  blocks.sort((a,b) => b.length-a.length || b[0].top-a[0].top);
  const lines = blocks[0] || [];
  for (const line of lines) Object.assign(line, findPlusSigns(ink,width,line));
  return {ink, lines, blocks, blueCount};
}

function findBonusLines(pixels) {
  const {lines} = findTextBlocks(pixels);
  return lines.length >= 2 ? lines : [];
}

// D2's small decorated plus can look like a digit. Look for an isolated,
// centrally positioned cross followed by a taller glyph. Never edit digits.
function findPlusSigns(ink, width, {left, top, right, bottom}) {
  const h = bottom - top;
  const glyphs = [];
  let glyph;
  for (let x = left; x < right; x++) {
    for (let y = top; y < bottom; y++) {
      if (!ink[y * width + x]) continue;
      if (!glyph || glyph.right < x) {
        glyph = {left:x, top:y, right:x+1, bottom:y+1};
        glyphs.push(glyph);
      }
      glyph.top = Math.min(glyph.top, y);
      glyph.bottom = Math.max(glyph.bottom, y+1);
      glyph.right = x+1;
    }
  }
  // Printed lists sometimes use a full-height '+' that OCR reads as
  // a minus. Check all four arms and the empty diagonals separately.
  let leadingCross = false;
  const first = glyphs[0];
  if (first && glyphs[1]) {
    const w = first.right-first.left, size = first.bottom-first.top;
    if (size >= h*0.65 && size <= h && Math.abs(w-size) <= size*0.18 &&
        glyphs[1].left-first.right < h*0.5) {
      const centre = Math.floor((first.top+first.bottom)/2)*width +
        Math.floor((first.left+first.right)/2);
      const arm = Math.max(2, Math.floor(size/3));
      const occupied = (x,y) => Boolean(ink[centre + arm*(y*width+x)]);
      leadingCross = occupied(0,0) && [-1,1].every(d => occupied(d,0) && occupied(0,d) &&
        !occupied(d,1) && !occupied(d,-1));
    }
  }
  const signs = [];
  for (let i=0; i<glyphs.length-1; i++) {
    const g = glyphs[i], next = glyphs[i+1];
    const w = g.right - g.left, size = g.bottom - g.top;
    if (i && g.left - glyphs[i-1].right < h * 0.6) continue;
    if (size < h * 0.35 || size > h * 0.65 || Math.abs(w - size) > size * 0.25 ||
        g.top <= top || g.bottom >= bottom || next.left - g.right > h * 0.5 ||
        next.bottom - next.top < h * 0.75) continue;
    const x = (g.left + g.right) / 2, y = (g.top + g.bottom) / 2;
    const center = Math.floor(y) * width + Math.floor(x);
    const arm = Math.max(1, Math.floor(size / 3));
    if (ink[center] && ink[center-arm] && ink[center+arm] &&
        ink[center-width*arm] && ink[center+width*arm]) {
      const singleStem = next.right-next.left < h*0.3 &&
        (!glyphs[i+2] || glyphs[i+2].left-next.right > h*0.6);
      signs.push({x,y,size,singleStem});
    }
  }
  return {signs, leadingCross, numberShape:readNarrowNumber(glyphs,h)};
}

// In the modern font a 1 is a narrow upright stem and Ø can produce
// two OCR symbols. Use the actual number of separated glyphs, only
// for a run made of stems and round zeroes immediately after a cross.
function readNarrowNumber(glyphs,h) {
  if (h < 8) return null;
  for (const [i,g] of glyphs.entries()) {
    const side = g.bottom-g.top;
    if (side < h*0.4 || side > h*0.64 || Math.abs(g.right-g.left-side) > side*0.3) continue;
    if (i && (glyphs.length-i > 6 || g.left-glyphs[i-1].right < h*0.6)) continue;
    let shape = '';
    for (let k=i+1; k<glyphs.length && k<=i+5; k++) {
      const current = glyphs[k];
      const height = current.bottom-current.top;
      if (current.left-glyphs[k-1].right > h*0.72 || height < h*0.8) break;
      const ratio = (current.right-current.left)/height;
      // The trailing percent sign can be as broad as a slashed zero.
      if (ratio < 0.36) shape += '1';
      else if (ratio >= 0.89 && ratio <= 1.32) shape += '0';
      else break;
      const next = glyphs[k+1];
      if (!next || next.left-current.right > h*0.72) {
        if (shape.startsWith('1') && shape.length > 1) return {shape,suffix:!next};
        break;
      }
    }
  }
  return null;
}

function checkNarrowNumber(text, numberShape) {
  if (!numberShape) return text;
  const {shape,suffix} = numberShape;
  const pattern = suffix ? /([*+#]+) *([10IOJ|[\]@®Ø]+9?)(%)$/i :
    /^([*+#]+) *([10IOJ|[\]@®Ø]+9?)(%?)(?= )/i;
  return text.replace(pattern, (match,sign,digits,unit) => {
    const expected = unit ? shape.slice(0,-1) : shape;
    if (unit && !shape.endsWith('0')) return match;
    const seen = digits.toUpperCase().replace(/[IJ|[\]]/g,'1').replace(/[O@®Ø]/g,'0');
    // Keep valid readings, including 19 and 109. Only account for a
    // missing or duplicate stroke, or a zero split into two characters.
    const duplicated = (long,short) => long.length === short.length+1 &&
      [...long].some((c,i) => c === long[i+1] && long.slice(0,i)+long.slice(i+1) === short);
    if (expected.length < 2 || (seen === expected && !/J/i.test(digits))) return match;
    if (seen !== expected && !duplicated(seen,expected) && !duplicated(expected,seen) &&
        !(seen === expected+'9' && expected.endsWith('0'))) return match;
    return '+'+expected+unit;
  });
}

// A small camera tilt can merge several long lines into one blue band.
// Only rotate when the projection is sharper AND more rows become legible.
function straighten(source, detection) {
  const {lines, ink, blocks} = detection;
  if (lines.length < 2) return null;
  const pitch = (lines.at(-1).cy-lines[0].cy)/(lines.length-1);
  const cx = lines[0].cx;
  const nearby = blocks.slice(1).flat().some(row =>
    row.h > pitch*1.35 && Math.abs(cx-row.cx) < pitch*3 &&
    row.bottom > lines[0].top-8*pitch && row.top < lines.at(-1).bottom+4*pitch);
  if (!nearby) return null;
  const {width,height} = source;
  const span = Math.max(...lines.map(row => row.w));
  const top = Math.max(0, lines[0].top-Math.round(8*pitch));
  const bottom = Math.min(height,lines.at(-1).bottom+Math.round(4*pitch));
  const left = Math.max(0,Math.floor(cx-span));
  const right = Math.min(width,Math.ceil(cx+span));
  const points = [];
  const step = Math.max(1,Math.ceil(Math.sqrt((bottom-top)*(right-left)/500000)));
  for (let y=top; y<bottom; y+=step) {
    for (let x=left; x<right; x+=step) {
      if (ink[y*width+x]) points.push(x-cx,y-top);
    }
  }
  const pad = Math.ceil(span*0.08);
  const counts = new Int32Array(bottom-top+2*pad+2);
  function sharpness(slope) {
    counts.fill(0);
    for (let i=0; i<points.length; i+=2) {
      counts[pad + points[i+1] - Math.round(slope*points[i])]++;
    }
    return counts.reduce((total,count) => total + count*count, 0);
  }
  let best = sharpness(0)*1.07, slope = 0;
  for (let k=-15; k<=15; k++) {
    const score = sharpness(k/200);
    if (score > best) { best = score; slope = k/200; }
  }
  if (!slope) return null;
  const out = document.createElement('canvas');
  out.width = width;
  out.height = height;
  const draw = out.getContext('2d', {willReadFrequently:true});
  const cy = (top+bottom)/2;
  draw.translate(cx,cy);
  draw.rotate(-Math.atan(slope));
  draw.drawImage(source,-cx,-cy);
  const pixels = draw.getImageData(0,0,width,height);
  const corrected = findTextBlocks(pixels);
  return corrected.lines.length > lines.length ? {pixels, detection:corrected} : null;
}

// A slashed zero can look like @ or 9. On the OCR copy only, clear the
// interior of a closed, round glyph with ink through its centre. Exclude
// small plus signs, digits with a tail and open characters.
function openSlashedZeros(patch, lines, top, pitch) {
  const {data,width,height} = patch;
  for (const row of lines) {
    const y0 = Math.max(0,Math.floor(row.cy-pitch*0.39)-top);
    const y1 = Math.min(height,Math.ceil(row.cy+pitch*0.39)-top);
    const glyphs = [];
    let glyph;
    for (let x=0; x<width; x++) {
      for (let y=y0; y<y1; y++) {
        if (data[(y*width+x)*4] > 122) continue;
        if (!glyph || x > glyph.right+1) {
          glyph = {left:x, right:x, top:y, bottom:y};
          glyphs.push(glyph);
        }
        glyph.right = x;
        glyph.top = Math.min(glyph.top,y);
        glyph.bottom = Math.max(glyph.bottom,y);
      }
    }
    for (const g of glyphs) {
      const w = g.right-g.left+1, h = g.bottom-g.top+1;
      if (h < 8 || h < pitch*0.47 || h > pitch*0.68 || w/h < 0.89 || w/h > 1.32) continue;
      const value = (x,y) => data[(Math.round(g.top+y*(h-1))*width+Math.round(g.left+x*(w-1)))*4];
      const corners = [[0,0],[1,1],[0,1],[1,0]];
      if (corners.some(([x,y]) => value(x,y) < 112)) continue;
      const edges = [[0,0.5],[1,0.5],[0.5,0],[0.5,1]];
      if (edges.some(([x,y]) => Math.min(value(x,y), value(0.15+0.7*x,0.15+0.7*y),
          value(0.08+0.84*x,0.08+0.84*y)) > 140)) continue;
      if (Math.min(value(0.5,0.5),value(0.45,0.5),value(0.55,0.5)) > 114) continue;
      for (let y=g.top; y<=g.bottom; y++) {
        for (let x=g.left; x<=g.right; x++) {
          const radius = Math.hypot((x-g.left+0.5)/w-0.5, (y-g.top+0.5)/h-0.5);
          if (radius >= 0.344) continue;
          const i = (y*width+x)*4;
          data[i] = data[i+1] = data[i+2] = 255;
        }
      }
    }
  }
}

// Some item filters highlight individual bonuses in gold, cyan or green.
// Follow the same centred baselines only when multiple coloured lines
// extend the original blue block. A single item title is insufficient.
function findHighlightedLines(pixels, lines) {
  if (lines.length < 2) return null;
  const {width,height,data} = pixels;
  const first = lines[0], last = lines.at(-1);
  const pitch = (last.cy-first.cy)/(lines.length-1);
  const span = Math.max(12*pitch, ...lines.map(line => 0.6*line.w));
  const x0 = Math.max(0,Math.floor(first.cx-span)), x1 = Math.min(width,Math.ceil(first.cx+span));
  const y0 = Math.max(0,Math.floor(first.top-6*pitch)), y1 = Math.min(height,Math.ceil(last.bottom+8*pitch));
  const highlightRatio = ({left,right,top,bottom}, includeGold = false) => {
    let count = 0;
    for (let y=top; y<bottom; y++) {
      for (let x=left; x<right; x++) {
        const i = (y*width+x)*4;
        const g = data[i+1];
        if (g > 145 && (g-data[i] > 40 || (includeGold && g-data[i+2] > 40))) count++;
      }
    }
    return count / ((right-left)*(bottom-top));
  };
  if (highlightRatio({left:x0,right:x1,top:y0,bottom:y1}) < 0.001) return null;
  const {blocks} = findTextBlocks(pixels, {mixed:true, x0, x1, y0, y1});
  for (const block of blocks) {
    if (block.length < lines.length+2 ||
        !lines.every(line => block.some(b => Math.abs(b.cy-line.cy) < pitch*0.3 &&
          Math.abs(b.cx-line.cx) < pitch))) continue;
    if (!block.some(line => highlightRatio(line) >= 0.04)) continue;
    const coloured = block.filter(line => highlightRatio(line, true) >= 0.01);
    if (coloured.length < 2) continue;
    const start = Math.min(coloured[0].cy, first.cy) - pitch*1.3;
    return block.filter(line => line.cy >= start);
  }
  return null;
}

// A collage can leave only a couple of readable rows in each column.
// Require several genuinely centred blocks of similar type size with
// a wide separation before rejecting the image as a contact sheet.
function hasItemGrid(blocks) {
  const groups = blocks.filter(block => block.length >= 2 && block.every(row =>
    row.w >= 6*row.h && Math.abs(row.cx-block[0].cx) < row.h*0.6));
  if (groups.length < 3) return false;
  return groups.some(([row]) => {
    const similar = groups.filter(([other]) =>
      Math.min(row.h,other.h) >= Math.max(row.h,other.h)*0.7);
    return similar.length >= 3 && similar.some(([other]) => Math.abs(row.cx-other.cx) > 10*row.h);
  });
}

// On a wide montage the rows of two cards can overlap vertically. Check
// the outer columns independently. Each must contain a complete group
// with its own centre and margins, not just half of a long line.
function hasSeparateColumns(pixels) {
  const {width,height} = pixels;
  if (width < height*1.1) return false;
  const span = Math.floor(width/3);
  const column = x0 => {
    const x1 = x0+span;
    const {blocks} = findTextBlocks(pixels,{x0,x1});
    return blocks.filter(group => group.length >= 3 && group.filter(line =>
      Math.abs(line.cx-group[0].cx) < line.h && line.w > 6*line.h &&
      line.left > x0+2 && line.right < x1-2).length >= 3);
  };
  const left = column(0);
  if (!left.length) return false;
  return column(width-span).some(([b]) => left.some(([a]) =>
    Math.min(a.h,b.h) >= Math.max(a.h,b.h)*0.6 && b.cx-a.cx > 0.48*width));
}

// Blue digits beside white requirements can look like a second card.
// In a bonus block, most lines contain blue ink across the text itself.
function mostlyHeader(block, pixels, ink) {
  const {width,data} = pixels;
  return block.filter(line => {
    let blue = 0, white = 0;
    for (let y=line.top; y<line.bottom; y++) {
      for (let x=line.left; x<line.right; x++) {
        const i = y*width+x;
        if (ink[i]) blue++;
        if (Math.min(data[i*4],data[i*4+1],data[i*4+2]) > 135) white++;
      }
    }
    return blue < 0.14*line.w*line.h && white > 0.2*blue;
  }).length > block.length/2;
}

function centeredRows(lines) {
  if (lines.length < 2) return false;
  const first = lines[0];
  return lines.filter(row => Math.abs(row.cx-first.cx) < first.h &&
    row.h >= first.h*0.55 && row.h <= first.h*1.6 && row.w >= 4*row.h).length >= 2*lines.length/3;
}

// On large photos the blue belt, gloves or mana globe outside the
// tooltip can fuse several rows. Search within the column of the text.
// Keep a longer run only if it includes the previously located baselines.
function extendRows(pixels, detection) {
  const {width} = pixels;
  const {lines} = detection;
  const first = lines[0], last = lines.at(-1);
  const pitch = (last.cy-first.cy)/(lines.length-1);
  const cx = lines.map(r => r.cx).sort((a,b) => a-b)[Math.floor(lines.length/2)];
  const radius = Math.min(width*0.42, Math.max(pitch*8, Math.max(...lines.map(r => r.w))*0.5));
  const x0 = Math.max(0, Math.floor(cx-radius)), x1 = Math.min(width, Math.ceil(cx+radius));
  const includes = group => group.length > lines.length && centeredRows(group) &&
    lines.every(r => group.some(g => Math.abs(r.cy-g.cy) < pitch*0.36 && Math.abs(g.cx-cx) < pitch));
  if (x1-x0 < width*0.94) {
    const isolated = findTextBlocks(pixels, {x0,x1,strict:true});
    if (includes(isolated.lines)) return isolated;
  }
  const pale = findTextBlocks(pixels,{pale:true});
  return includes(pale.lines) ? pale : detection;
}

// A photo over a bright inventory benefits from a high threshold.
// For a missing damage line, instead keep faint, narrow digits.
const detailCrops = {
  catalogue: {radius:16, rows:12, floor:40, ceiling:175, target:48, integer:true},
  wide: {radius:11, rows:12, floor:145, ceiling:250, target:58},
  thin: {radius:11, rows:12, floor:40, ceiling:175, target:48, integer:true},
  hand: {radius:10, rows:11, floor:45, ceiling:190, target:54}
};

function prepareHeading(pixels, lines, dense = false, retry = false, tight = false) {
  // The label, item type and weapon damage are above the blue affixes.
  // Read only a few centred lines and never feed them into the bonus parser.
  const {width,data} = pixels;
  const median = values => values.sort((a,b) => a-b)[Math.floor(values.length/2)];
  const pitch = median(lines.slice(1).map((r,i) => r.cy-lines[i].cy)) || lines[0].h*1.8;
  const centre = median(lines.map(row => row.cx));
  const bottom = Math.floor(lines[0].top - 0.12*pitch);
  if (bottom < pitch || pitch < 6) return null;
  const crop = detailCrops[retry];
  const radius = (crop?.radius ?? (tight ? (retry ? 6 : 8) : 9))*pitch;
  const left = Math.max(0, Math.floor(centre-radius));
  const right = Math.min(width, Math.ceil(centre+radius));
  const rowCount = crop?.rows ?? (tight ? 3 : 10);
  const top = Math.max(0, bottom - Math.ceil(rowCount*pitch));
  const w = right-left, h = bottom-top;
  const patch = document.createElement('canvas');
  patch.width = w;
  patch.height = h;
  const ctx = patch.getContext('2d');
  const dst = ctx.createImageData(w,h);
  // Dim type names can sit between the gold title and white requirements.
  // The dense legacy font needs a higher threshold to separate digits.
  const floor = crop?.floor ?? (tight ? (retry ? 115 : 90) : retry ? 65 : dense ? 85 : 25);
  const ceiling = crop?.ceiling ?? (dense ? 190 : 195);
  const contrast = retry === true && !tight ? 1.8 : 255 / (ceiling-floor);
  let ink = 0;
  for (let y=0; y<h; y++) {
    for (let x=0; x<w; x++) {
      const i = ((y+top)*width+x+left)*4, o = (y*w+x)*4;
      const intensity = Math.max(data[i],data[i+1],data[i+2]);
      if (intensity >= 145) ink++;
      dst.data[o] = dst.data[o+1] = dst.data[o+2] = 255-(intensity-floor)*contrast;
      dst.data[o+3] = 255;
    }
  }
  if (ink < pitch*pitch*0.25) return null;
  // A short card may have just a title, type and level. If most of the
  // area above it is bright inventory, isolate those rows on the dark card.
  if (ink > w*h*0.3 && !crop) return tight ? null : prepareHeading(pixels,lines,dense,retry,true);
  const rows = Array.from({length:rowCount},(_,i) => ({cy:lines[0].cy-(i+1)*pitch}));
  if (!tight && retry !== true && !crop?.integer) openSlashedZeros(dst,rows,top,pitch);
  ctx.putImageData(dst,0,0);
  const out = document.createElement('canvas');
  const target = crop?.target ?? (dense ? 56 : 64);
  const zoom = Math.min(crop ? 7 : 5, target/pitch);
  // Keep the original pixel grid on the second pass over small digits.
  const scale = crop?.integer || (retry === true && pitch < 18) ? Math.max(1,Math.round(zoom)) : zoom;
  if ((w*scale+40)*(h*scale+40) > 4000000) return null;
  out.width = Math.round(w*scale)+40;
  out.height = Math.round(h*scale)+40;
  const draw = out.getContext('2d');
  draw.fillStyle = 'white';
  draw.fillRect(0,0,out.width,out.height);
  draw.imageSmoothingQuality='high';
  draw.drawImage(patch,20,20,w*scale,h*scale);
  return out;
}

function prepareTooltip(image, turn = 0) {
  const w0 = image.naturalWidth, h0 = image.naturalHeight;
  if (!w0 || !h0) return null;
  // Bound the working set on large phone photos, preserving aspect ratio.
  const factor = w0*h0 > 9000000 ? 2048/Math.max(w0,h0) : 1;
  const w1 = Math.max(1,Math.round(w0*factor)), h1 = Math.max(1,Math.round(h0*factor));
  const width = turn ? h1 : w1, height = turn ? w1 : h1;
  const source = document.createElement('canvas');
  source.width = width;
  source.height = height;
  const ctx = source.getContext('2d', {willReadFrequently:true});
  if (turn) {
    ctx.translate(turn > 0 ? width : 0, turn < 0 ? height : 0);
    ctx.rotate(turn * Math.PI/2);
  }
  ctx.drawImage(image, 0, 0, w1, h1);
  ctx.resetTransform();
  let pixels = ctx.getImageData(0, 0, width, height);
  let detection = findTextBlocks(pixels);
  if (!turn && detection.blueCount >= width*height*0.008 && hasSeparateColumns(pixels)) {
    return {multiple:true};
  }
  // A blue cast on a monitor photo can join adjacent rows into large
  // rectangles. Retry with a stronger colour threshold in this case.
  const lastBlue = detection.lines.at(-1);
  const merged = lastBlue && detection.blocks.slice(1).some(block => {
    const row = block[0], gap = row.top-lastBlue.bottom;
    return gap >= 0 && gap < 2*lastBlue.h && row.h > 2*lastBlue.h &&
      Math.abs(row.cx-lastBlue.cx) < 2*lastBlue.h;
  });
  const original = detection;
  // A blue gem or another inventory icon can join a few lines to one
  // another. Recheck fragmented blocks and short runs before rotating.
  if (merged || detection.blueCount > width*height*0.09 ||
      (detection.lines.length >= 2 && detection.lines.length <= 4 && width > 400)) {
    const strict = findTextBlocks(pixels,{strict:true});
    if (strict.lines.length > detection.lines.length && (merged || centeredRows(strict.lines))) detection = strict;
  }
  if (!turn && detection.blocks.length > 1 && detection.lines.length >= 2) {
    const narrow = findTextBlocks(pixels,{narrow:true});
    if (centeredRows(narrow.lines) && (narrow.lines.length > detection.lines.length ||
        (!centeredRows(detection.lines) && narrow.lines.length >= 2 &&
         detection.blocks.slice(1).some(group => group.length >= 2 &&
           Math.abs(group[0].cy-narrow.lines[0].cy) < narrow.lines[0].h)))) detection = narrow;
  }
  if (!turn && detection.lines.length > 2 && detection.blocks.length > 1 && width >= 600) {
    detection = extendRows(pixels,detection);
  }
  // A phone photo saved on its side has no horizontal block of bonus
  // lines. Only accept the rotation when a full card becomes visible.
  if (!turn && detection.lines.length < 3 && !centeredRows(detection.lines) && detection.blueCount >= 160) {
    const turned = prepareTooltip(image, -1);
    if (turned?.lines?.length >= 4) {
      turned.reverse = () => prepareTooltip(image, 1);
      return turned;
    }
  }
  if (turn && detection.lines.length < 4) return null;
  // Extra contrast can split a slanted band into individual rows while
  // leaving the glyphs tilted. Use the original ink to measure that angle.
  const rotated = original !== detection && straighten(source,original);
  const tilt = rotated && rotated.detection.lines.length >= detection.lines.length
    ? rotated : straighten(source,detection);
  if (tilt) ({pixels,detection} = tilt);
  const {blocks, ink} = detection;
  const mixed = findHighlightedLines(pixels,detection.lines);
  const lines = mixed || detection.lines;
  if (!lines.length) return null;
  const first = lines[0], last = lines.at(-1);
  if (lines.length === 1 && (first.w < first.h*8 || first.h < 6)) return null;

  // Separate cards must never silently contribute to the same score.
  const multiple = lines.length >= 3 && blocks.slice(1).some(other =>
    other.length >= 3 && (other[0].top > last.bottom + last.h*2 ||
      (other.at(-1).bottom < first.top - first.h*2 && !mostlyHeader(other,pixels,ink))) &&
    Math.min(first.h,other[0].h) > Math.max(first.h,other[0].h)*0.6);
  if (multiple || hasItemGrid(blocks)) return {multiple:true};

  // The legacy font uses dense cross-shaped plus signs on a pixel grid.
  const crosses = mixed ? [] : lines.flatMap(line => line.signs);
  const dense = crosses.filter(({x,y,size}) => {
    let count = 0;
    for (let i=0; i<size; i++) {
      for (let j=0; j<size; j++) count += ink[Math.floor(y-size/2+i)*width+Math.floor(x-size/2+j)];
    }
    return count >= size*size*0.7;
  });
  // Rotated phone photos can thicken the strokes of the modern font.
  // Reserve legacy digit correction for clean, upright pixel grids.
  if (!turn && !tilt && lines.length >= 2 && dense.length >= 2 && dense.length > crosses.length/2) {
    // A wide screenshot raises the minimum ink count per scanline.
    // Re-measure short glyphs within the card, without adding any rows.
    const inset = Math.min(...lines.map(row => row.left)) - first.h;
    const end = Math.max(...lines.map(row => row.right)) + first.h;
    if (first.h < 12 && end-inset < width/2) {
      const local = findTextBlocks(pixels, {
        x0:Math.max(0,inset), x1:Math.min(width,end),
        y0:Math.max(0,first.top-3), y1:Math.min(height,last.bottom+3)
      });
      if (local.lines.length === lines.length && local.lines.every((row,i) =>
          Math.abs(row.cy-lines[i].cy) <= 2 && Math.abs(row.cx-lines[i].cx) <= first.h)) {
        return prepareLegacyTooltip(source,ctx,pixels,local.lines);
      }
    }
    return prepareLegacyTooltip(source,ctx,pixels,lines);
  }

  const gaps = lines.slice(1).map((row,i) => row.cy-lines[i].cy).sort((a,b) => a-b);
  const pitch = gaps.length ? gaps[Math.floor(gaps.length/2)] : first.h*1.8;
  const left = Math.max(0,Math.floor(Math.min(...lines.map(b => b.left))-pitch*0.35));
  const right = Math.min(width,Math.ceil(Math.max(...lines.map(b => b.right))+pitch*0.35));
  const top = Math.max(0,Math.floor(first.top-pitch*0.25));
  const bottom = Math.min(height,Math.ceil(last.bottom+pitch*0.25));
  const w = right-left, h = bottom-top, margin = 24;
  const scale = Math.min(6,60/pitch);
  if ((w*scale+2*margin)*(h*scale+2*margin) > 4000000) return null;

  let background = 0, area = 0;
  for (const row of lines) {
    for (let y=row.top; y<row.bottom; y++) {
      for (let x=row.left; x<row.right; x++) {
        const i = y*width+x;
        if (!ink[i] && pixels.data[i*4+2] > 130) background++;
        area++;
      }
    }
  }
  const busy = Boolean(tilt || mixed) || background > area*0.02;
  function renderCanvas(target, highContrast, isolate = null) {
    const crop = document.createElement('canvas');
    crop.width = w;
    crop.height = h;
    const write = crop.getContext('2d');
    const patch = write.createImageData(w,h);
    // Keep the blue channel's antialiasing. On bright backgrounds blank
    // the space around each line to exclude the inventory and hotkeys.
    for (let y=0; y<h; y++) {
      const row = highContrast && lines.find(line => isolate ?
        y+top >= line.top-2 && y+top < line.bottom+2 : Math.abs(y+top-line.cy) < pitch*0.47);
      for (let x=0; x<w; x++) {
        const pos = ((y+top)*width+x+left)*4;
        const blue = mixed ? Math.max(pixels.data[pos],pixels.data[pos+1],pixels.data[pos+2]) :
          pixels.data[pos+2];
        let value = (blue-20)*1.24;
        if (isolate) {
          // Short lines over the inventory can pick up grid edges as extra
          // digits. Follow each line's ink bounds and retain faint strokes.
          value = row && x+left >= row.left-2 && x+left < row.right+2 ?
            (blue-isolate.floor)*isolate.gain : 0;
        } else if (highContrast) {
          const onLine = row && x+left >= row.left-0.23*pitch && x+left < row.right+0.23*pitch;
          value = onLine ? (blue-100)*1.65 : 0;
        }
        const i = (y*w+x)*4;
        patch.data[i] = patch.data[i+1] = patch.data[i+2] = 255-value;
        patch.data[i+3] = 255;
      }
    }
    if (!highContrast) openSlashedZeros(patch,lines,top,pitch);
    write.putImageData(patch,0,0);
    const out = document.createElement('canvas');
    const zoom = Math.min(6,target/pitch);
    const s = isolate ? Math.round(zoom) : zoom;
    out.width = Math.round(w*s)+2*margin;
    out.height = Math.round(h*s)+2*margin;
    const draw = out.getContext('2d');
    draw.fillStyle = 'white';
    draw.fillRect(0,0,out.width,out.height);
    draw.imageSmoothingQuality = 'high';
    draw.drawImage(crop,margin,margin,w*s,h*s);
    return out;
  }

  const small = pitch < 18;
  const canIsolate = small && !mixed && !tilt && lines.length > 1;
  function isolated(retry) {
    return retry ? renderCanvas(48,true,{floor:85,gain:255/135}) :
      renderCanvas(64,true,{floor:80,gain:2});
  }
  return {
    heading:retry => prepareHeading(pixels,lines,false,retry),
    canvas:renderCanvas(small ? 48 : 54, Boolean(tilt)),
    comparison:renderCanvas(small || busy ? 54 : 48, busy && !tilt),
    tieBreak:() => renderCanvas(46, false),
    rows:canIsolate && pitch <= 15 ? mode => renderRows(pixels,lines,mode) : null,
    isolated:canIsolate ? isolated : null,
    lines, adaptive:true
  };
}

// Separate each baseline before enlarging tiny glyphs. Colour contrast
// suppresses white inventory markings. The other views retain the blue
// channel alone, at a different scale and with a different threshold.
function renderRows({width,height,data}, lines, mode) {
  const gaps = lines.slice(1).map((row,i) => row.cy-lines[i].cy).sort((a,b) => a-b);
  const pitch = gaps[Math.floor(gaps.length/2)];
  if (!pitch || pitch < 6) return null;
  const left = Math.max(0, Math.min(...lines.map(row => row.left))-2);
  const right = Math.min(width, Math.max(...lines.map(row => row.right))+2);
  const [target,floor,gain] = {colour:[52,12,2.3], light:[48,20,1.35], crisp:[58,35,2.5]}[mode];
  const scale = mode === 'crisp' ? Math.round(target/pitch) : target/pitch;
  const w = Math.round((right-left)*scale), h = target*lines.length;
  if (!scale || (w+50)*(h+36) > 4000000) return null;
  const out = document.createElement('canvas');
  out.width = w+50;
  out.height = h+36;
  const draw = out.getContext('2d');
  draw.fillStyle = 'white';
  draw.fillRect(0,0,out.width,out.height);
  draw.imageSmoothingQuality = 'high';
  for (const [k,line] of lines.entries()) {
    const top = Math.max(0,Math.floor(line.cy-pitch*0.42));
    const bottom = Math.min(height,Math.ceil(line.cy+pitch*0.42));
    const strip = document.createElement('canvas');
    strip.width = right-left;
    strip.height = bottom-top;
    const ctx = strip.getContext('2d');
    const patch = ctx.createImageData(strip.width,strip.height);
    patch.data.fill(255);
    for (let y=top; y<bottom; y++) {
      for (let x=Math.max(left,line.left-3); x<Math.min(right,line.right+3); x++) {
        const i = (y*width+x)*4, j = ((y-top)*strip.width+x-left)*4;
        const blue = data[i+2] - (mode === 'colour' ? (data[i]+data[i+1])/2 : 0);
        patch.data[j] = patch.data[j+1] = patch.data[j+2] = 255-(blue-floor)*gain;
      }
    }
    ctx.putImageData(patch,0,0);
    const y = Math.round(18+(k+0.5)*target-strip.height*scale/2);
    draw.drawImage(strip,25,y,w,Math.round(strip.height*scale));
  }
  return out;
}

// Faint text over the inventory benefits from masking and a stronger
// contrast stretch. Preserve fine strokes on high-contrast screenshots.
function faintBlueText({data,width}, lines) {
  let total = 0, bright = 0;
  for (const {left,right,top,bottom} of lines) {
    for (let y=top; y<bottom; y++) {
      for (let x=left; x<right; x++) {
        const i = (y*width+x)*4, blue = data[i+2];
        if (blue < 96 || blue-Math.max(data[i],data[i+1]) < 26) continue;
        total++;
        if (blue >= 180) bright++;
      }
    }
  }
  return bright < total*0.05;
}

function prepareLegacyTooltip(source,ctx,pixels,lines) {
  const {width,height} = pixels;
  const h = lines[0].bottom - lines[0].top;
  const left = Math.max(0, Math.min(...lines.map(row => row.left)) - h);
  const right = Math.min(width, Math.max(...lines.map(row => row.right)) + h);
  const small = width <= 1.4 * (right - left) && lines[0].top < (right - left);
  // A long block has enough text for page segmentation on its own. Exclude
  // the inventory and the white requirements, which can be as tall as the
  // bonuses themselves. Keep the extra context for short, sparse tooltips.
  const isolate = lines.length >= 10 && faintBlueText(pixels,lines);
  const top = small && !isolate ? 0 : Math.max(0, lines[0].top - Math.ceil(h / 2));
  const bottom = Math.min(height, lines.at(-1).bottom + Math.ceil(h / 2));
  // Target ~30 pixels per capital using the baseline spacing rather than
  // individual glyph heights, which vary with antialiasing.
  const pitch = (lines.at(-1).top - lines[0].top) / (lines.length-1);
  // Use whole multiples of the original pixel grid when comparing two
  // sizes. A fractional resample can close the upper gap of a small 3.
  const scale = Math.min(4, Math.max(1, isolate ? Math.round(48 / pitch) : 48 / pitch));
  const checkScale = isolate ? (scale === 4 ? 3 : scale+1) : scale;
  const margin = 24;
  const cropWidth = right - left, cropHeight = bottom - top;
  const maxScale = Math.max(scale,checkScale);
  if ((cropWidth*maxScale + 2*margin) * (cropHeight*maxScale + 2*margin) > 4000000) return null;
  const patch = ctx.getImageData(left, top, cropWidth, cropHeight);

  function renderCanvas(boostContrast, enhanceSigns = true, zoom = scale) {
    const out = document.createElement('canvas');
    out.width = cropWidth*zoom + 2*margin;
    out.height = cropHeight*zoom + 2*margin;
    for (let y=top; y<bottom; y++) {
      const row = isolate && lines.find(line => y >= line.top-2 && y < line.bottom+2);
      for (let x=left; x<right; x++) {
        const blue = pixels.data[(y*width + x)*4 + 2];
        const ink = isolate ? (row && x >= row.left-2 && x < row.right+2 ? (blue-50)*1.7 : 0) :
          boostContrast ? (blue-20)*255/180 : blue;
        const i = ((y-top)*cropWidth + x-left)*4;
        patch.data[i] = patch.data[i+1] = patch.data[i+2] = 255-ink;
      }
    }
    ctx.putImageData(patch, left, top);
    const draw = out.getContext('2d');
    draw.fillStyle = 'white';
    draw.fillRect(0, 0, out.width, out.height);
    draw.imageSmoothingQuality = 'high';
    draw.drawImage(source, left, top, right-left, bottom-top, margin, margin,
      (right-left)*zoom, (bottom-top)*zoom);
    if (!enhanceSigns) return out;
    for (const {signs} of lines) {
      for (const {x,y,size} of signs) {
        const cx = margin + (x-left)*zoom, cy = margin + (y-top)*zoom;
        const unit = size * zoom;
        draw.fillStyle = 'white';
        draw.fillRect(cx-unit, cy-unit, 1.8*unit, 2*unit);
        draw.fillStyle = 'black';
        draw.fillRect(cx-0.6*unit, cy-0.13*unit, 1.2*unit, 0.26*unit);
        draw.fillRect(cx-0.13*unit, cy-0.6*unit, 0.26*unit, 1.2*unit);
      }
    }
    return out;
  }

  return {
    heading:retry => prepareHeading(pixels,lines,!top && !retry,retry),
    canvas:renderCanvas(true),
    comparison:renderCanvas(false,true,checkScale),
    tieBreak:small ? null : () => renderCanvas(false,false),
    rows:mode => renderRows(pixels,lines,mode),
    lines:lines.map(row => ({
      y: margin + (row.cy-top)*scale,
      comparisonY: margin + (row.cy-top)*checkScale,
      stem: row.signs.some(sign => sign.singleStem && sign.x-row.left < h)
    }))
  };
}

// Measure an isolated glyph on a common grid regardless of OCR zoom.
function glyphInk({width, height, data}) {
  return function ink(x0, y0, x1, y1) {
    let total = 0, count = 0;
    for (let y=y0; y<=y1; y++) {
      for (let x=x0; x<=x1; x++) {
        const i = Math.round((height-1)*y/20)*width + Math.round((width-1)*x/20);
        total += 255-data[4*i];
        count++;
      }
    }
    return total/count;
  };
}

// The legacy 5 has a broad flat cap and a vertical left edge. The 6 has
// a narrow diagonal stroke starting on the right.
function flatToppedFive(patch) {
  const {width,height} = patch;
  if (height < 18 || width < height*0.48 || width > height*0.88) return false;
  const ink = glyphInk(patch);
  const left = ink(4,2,7,5), right = ink(12,2,15,5);
  const stem = ink(6,5,8,7), gap = ink(11,5,14,7);
  const cap = Math.min(left,right) > 85 || (left > 105 && right > 75 && stem > 1.6*gap);
  return cap && left > 0.8*right && left <= 2*right && stem > 1.2*gap;
}

// In this font the 3 has a closed lower bowl, like an 8. The open upper
// left must be substantially lighter than all three surrounding strokes.
function openThree(patch) {
  const {width,height} = patch;
  if (height < 18 || width < height*0.48 || width > height*0.85) return false;
  const ink = glyphInk(patch);
  const gap = ink(2,7,5,9), cap = ink(4,1,11,4);
  const right = ink(11,5,15,8), bowl = ink(3,12,7,16);
  const weakest = Math.min(cap,right,bowl);
  return weakest > 90 && gap < 0.55*weakest;
}

function readLegacyDigits(text, line, canvas, tooltip) {
  if (!canvas || !line.words || !/[68]/.test(text)) return text;
  let offset = 0;
  const chars = text.split('');
  for (const word of line.words) {
    const start = text.indexOf(word.text,offset);
    if (start < 0) return text;
    offset = start + word.text.length;
    const symbols = word.symbols;
    if (!symbols || symbols.map(s => s.text).join('') !== word.text) continue;
    for (const [j, symbol] of symbols.entries()) {
      if (!['6','8'].includes(symbol.text) || !symbol.bbox) continue;
      const {x0,y0,x1,y1} = symbol.bbox;
      // Merged or overlapping boxes cannot identify a single digit.
      if (symbols[j-1]?.bbox?.x1 > x0+2 || symbols[j+1]?.bbox?.x0 < x1-2 ||
          x1 <= x0 || y1 <= y0) continue;
      const patch = canvas.getContext('2d').getImageData(x0,y0,x1-x0,y1-y0);
      if (symbol.text === '6' && flatToppedFive(patch)) {
        chars[start+j] = '5';
        tooltip.checkedFive = true;
      } else if (symbol.text === '8' && openThree(patch)) {
        chars[start+j] = '3';
        tooltip.checkedThree = true;
      }
    }
  }
  return chars.join('');
}

// The small-font fallback preserves whole pixels. Verify ambiguous digits
// against their own glyph, including those in the physical damage header.
function readIsolatedText(data, canvas, checks) {
  if (!data.lines?.length) return data.text.trim();
  return data.lines.map(line => readLegacyDigits(line.text.trim(),line,canvas,checks)).join('\n');
}

// OCR sometimes returns both "0" and "O" for the very same printed
// glyph. Only collapse the pair when their symbol boxes overlap on both
// axes and the word is a number. Real consecutive zeros have separate boxes.
function removeOverlappingZeros(text, line) {
  if (!/[0OQ@®Ø]{2}/i.test(text)) return text;
  let offset = 0, result = '';
  for (const word of line.words || []) {
    const start = text.indexOf(word.text,offset);
    if (start < 0) return text;
    result += text.slice(offset,start);
    offset = start + word.text.length;
    const symbols = word.symbols;
    if (!/^[+#*]?[0-9OQ@®ØI|\[\]]+%?$/i.test(word.text) ||
        !symbols || symbols.map(s => s.text).join('') !== word.text) {
      result += word.text;
      continue;
    }
    const overlaps = (a,b,c,d) => {
      const length = Math.min(b-a,d-c);
      return length > 0 && Math.min(b,d)-Math.max(a,c) >= length*0.75;
    };
    let previous;
    for (const symbol of symbols) {
      const a = previous?.bbox, b = symbol.bbox;
      if (a && b && /^[0OQ@®Ø]{2}$/i.test(previous.text+symbol.text) &&
          overlaps(a.x0,a.x1,b.x0,b.x1) && overlaps(a.y0,a.y1,b.y0,b.y1)) {
        result = result.slice(0,-1) + '0';
        continue;
      }
      result += symbol.text;
      previous = symbol;
    }
  }
  return result + text.slice(offset);
}

function readTooltip(data, tooltip, canvas = tooltip?.canvas) {
  const raw = data.text.trim();
  if (!tooltip || !data.lines?.length) return raw;
  const lines = raw.split('\n');
  if (lines.filter(s => s.trim()).length !== data.lines.length) return raw;
  let index = 0;
  return lines.map(text => {
    if (!text.trim()) return text;
    const line = data.lines[index++];
    if (tooltip.adaptive) {
      let corrected = removeOverlappingZeros(text, line);
      if (corrected !== text) tooltip.checkedZero = true;
      if (tooltip.lines?.length === data.lines.length) {
        const row = tooltip.lines[index-1];
        if (row.leadingCross) corrected = corrected.replace(/^-{1,2} *(?=\d)/, '+');
        const checked = checkNarrowNumber(corrected,row.numberShape);
        if (checked !== corrected) tooltip.checkedStrokes = true;
        return checked;
      }
      return corrected;
    }
    const corrected = readLegacyDigits(text,line,canvas,tooltip);
    const box = line.bbox;
    // A lone 1 is a single upright stroke. Recover it only when the image
    // and the recognized line agree on its position.
    if (!box || !tooltip.lines.some(row => {
      const y = canvas === tooltip.comparison ? row.comparisonY ?? row.y : row.y;
      return row.stem && y >= box.y0 && y < box.y1;
    })) return corrected;
    return corrected.replace(/^\+ *[I!|]? +(?=T[OE®&] +[A-Z])/i, '+1 ');
  }).join('\n');
}

if (typeof module !== 'undefined') {
  module.exports = { findBonusLines, readTooltip, findTextBlocks, hasItemGrid, hasSeparateColumns, openSlashedZeros, flatToppedFive, openThree };
}

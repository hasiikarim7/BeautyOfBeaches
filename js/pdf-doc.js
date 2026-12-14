/* ==========================================================================
   BeautyOfBeaches — Pure Client-Side PDF & Word (.DOC) Exporter
   Zero external dependencies; works offline & across Chrome, Firefox, Edge, IE
   ========================================================================== */

(function (global) {
  'use strict';

  function sanitizeAscii(str) {
    return String(str || '')
      .replace(/[\u2018\u2019]/g, "'")
      .replace(/[\u201C\u201D]/g, '"')
      .replace(/[\u2013\u2014]/g, '-')
      .replace(/\u2022/g, '*')
      .replace(/\u00B0/g, ' deg ')
      .replace(/[^\x20-\x7E]/g, ' ');
  }

  function escapePdfText(str) {
    return sanitizeAscii(str)
      .replace(/\\/g, '\\\\')
      .replace(/\(/g, '\\(')
      .replace(/\)/g, '\\)');
  }

  function wrapLines(text, maxChars) {
    var words = sanitizeAscii(text).split(/\s+/);
    var lines = [];
    var current = '';
    for (var i = 0; i < words.length; i++) {
      var w = words[i];
      if (!w) continue;
      if ((current + (current ? ' ' : '') + w).length > maxChars) {
        if (current) lines.push(current);
        current = w;
      } else {
        current = current ? current + ' ' + w : w;
      }
    }
    if (current) lines.push(current);
    return lines;
  }

  function buildLinesForBeaches(title, subtitle, beaches, org) {
    var rows = [];
    rows.push({ text: title, font: 'F2', size: 17, gap: 22 });
    rows.push({ text: subtitle, font: 'F1', size: 10, gap: 16 });
    rows.push({ text: 'Published by: ' + org.name + ' (' + org.developer + ')', font: 'F1', size: 9, gap: 13 });
    rows.push({ text: 'Email: ' + org.email + ' | Phone: ' + org.phone, font: 'F1', size: 9, gap: 18 });
    rows.push({ text: '--------------------------------------------------------------------------------', font: 'F1', size: 9, gap: 14 });

    for (var i = 0; i < beaches.length; i++) {
      var b = beaches[i];
      rows.push({ text: (i + 1) + '. ' + b.name + ' [' + b.zoneTag + ' - ' + b.biomeTag + ']', font: 'F2', size: 12, gap: 16 });
      rows.push({ text: '   Location: ' + b.location + ' | Coordinates: ' + b.coordinates, font: 'F1', size: 9.5, gap: 13 });
      rows.push({ text: '   Best Season: ' + b.bestSeason + ' | Water Clarity: ' + b.waterClarity + ' | Entry: ' + b.feeLabel + ' | Rating: ' + b.rating + '/5.0', font: 'F1', size: 9.5, gap: 14 });

      var descLines = wrapLines('Description: ' + b.description, 88);
      for (var d = 0; d < descLines.length; d++) {
        rows.push({ text: '   ' + descLines[d], font: 'F1', size: 9.5, gap: 12.5 });
      }

      var econLines = wrapLines('Economic Impact: ' + b.economicImpact, 88);
      for (var e = 0; e < econLines.length; e++) {
        rows.push({ text: '   ' + econLines[e], font: 'F1', size: 9.5, gap: 12.5 });
      }

      var transitLines = wrapLines('Bus & Flight Access: ' + b.transitSummary, 88);
      for (var t = 0; t < transitLines.length; t++) {
        rows.push({ text: '   ' + transitLines[t], font: 'F1', size: 9.5, gap: 12.5 });
      }

      rows.push({ text: '   Key Activities: ' + b.activities.join(', '), font: 'F1', size: 9, gap: 18 });
    }

    rows.push({ text: '--------------------------------------------------------------------------------', font: 'F1', size: 9, gap: 14 });
    rows.push({ text: 'Address: ' + org.address, font: 'F1', size: 8.5, gap: 12 });
    return rows;
  }

  function createPdfBlob(title, subtitle, beaches, org) {
    var rows = buildLinesForBeaches(title, subtitle, beaches, org);
    var pageHeight = 792;
    var topY = 748;
    var bottomY = 56;

    var pages = [];
    var currentStream = [];
    var y = topY;

    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      if (y - r.gap < bottomY) {
        pages.push(currentStream.join('\n'));
        currentStream = [];
        y = topY;
      }
      currentStream.push('BT /' + r.font + ' ' + r.size + ' Tf 48 ' + y.toFixed(1) + ' Td (' + escapePdfText(r.text) + ') Tj ET');
      y -= r.gap;
    }
    if (currentStream.length > 0) {
      pages.push(currentStream.join('\n'));
    }

    // Build PDF 1.4 object table
    // 1: Catalog, 2: Pages, 3: Font F1 (Helvetica), 4: Font F2 (Helvetica-Bold)
    // Followed by pairs of (Page obj, Content stream obj)
    var objects = [];
    var pageObjIds = [];
    var nextId = 5;

    for (var p = 0; p < pages.length; p++) {
      var pageId = nextId++;
      var contentId = nextId++;
      pageObjIds.push(pageId);

      var footerNote = '\nBT /F1 8 Tf 48 32 Td (BeautyOfBeaches Coastal Dossier - Page ' + (p + 1) + ' of ' + pages.length + ') Tj ET';
      var streamBody = pages[p] + footerNote;

      objects.push({
        id: pageId,
        body: '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 ' + pageHeight + '] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ' + contentId + ' 0 R >>'
      });
      objects.push({
        id: contentId,
        body: '<< /Length ' + streamBody.length + ' >>\nstream\n' + streamBody + '\nendstream'
      });
    }

    var allObjs = [
      { id: 1, body: '<< /Type /Catalog /Pages 2 0 R >>' },
      { id: 2, body: '<< /Type /Pages /Kids [' + pageObjIds.map(function (id) { return id + ' 0 R'; }).join(' ') + '] /Count ' + pageObjIds.length + ' >>' },
      { id: 3, body: '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>' },
      { id: 4, body: '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>' }
    ].concat(objects);

    var pdf = '%PDF-1.4\n';
    var offsets = [0];

    for (var k = 0; k < allObjs.length; k++) {
      offsets.push(pdf.length);
      pdf += allObjs[k].id + ' 0 obj\n' + allObjs[k].body + '\nendobj\n';
    }

    var xrefStart = pdf.length;
    pdf += 'xref\n0 ' + (allObjs.length + 1) + '\n';
    pdf += '0000000000 65535 f \n';
    for (var j = 1; j < offsets.length; j++) {
      var offStr = String(offsets[j]);
      while (offStr.length < 10) offStr = '0' + offStr;
      pdf += offStr + ' 00000 n \n';
    }

    pdf += 'trailer\n<< /Size ' + (allObjs.length + 1) + ' /Root 1 0 R >>\nstartxref\n' + xrefStart + '\n%%EOF';
    return new Blob([pdf], { type: 'application/pdf' });
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function createDocBlob(title, subtitle, beaches, org) {
    var htmlParts = [
      '<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">',
      '<head><meta charset="utf-8"><title>' + escapeHtml(title) + '</title>',
      '<style>',
      'body { font-family: Calibri, Arial, sans-serif; color: #0f2730; line-height: 1.45; }',
      'h1 { color: #0e7480; border-bottom: 2px solid #0e7480; padding-bottom: 6px; }',
      'h2 { color: #09535c; margin-top: 20px; }',
      'table { width: 100%; border-collapse: collapse; margin: 10px 0 18px; }',
      'th, td { border: 1px solid #cbd5e1; padding: 7px 10px; text-align: left; font-size: 11pt; }',
      'th { background-color: #e6f5f7; color: #09535c; }',
      '.meta-bar { background: #f2f7f8; padding: 10px 14px; border-left: 4px solid #0e7480; margin-bottom: 16px; }',
      '</style></head><body>',
      '<h1>' + escapeHtml(title) + '</h1>',
      '<div class="meta-bar"><strong>' + escapeHtml(subtitle) + '</strong><br/>',
      'Organization: ' + escapeHtml(org.name) + ' (' + escapeHtml(org.developer) + ')<br/>',
      'Email: ' + escapeHtml(org.email) + ' | Phone: ' + escapeHtml(org.phone) + '<br/>',
      'Address: ' + escapeHtml(org.address) + '</div>'
    ];

    for (var i = 0; i < beaches.length; i++) {
      var b = beaches[i];
      htmlParts.push('<h2>' + (i + 1) + '. ' + escapeHtml(b.name) + ' (' + escapeHtml(b.zoneTag) + ')</h2>');
      htmlParts.push('<table>');
      htmlParts.push('<tr><th>Location</th><td>' + escapeHtml(b.location) + '</td><th>Coordinates</th><td>' + escapeHtml(b.coordinates) + '</td></tr>');
      htmlParts.push('<tr><th>Best Season</th><td>' + escapeHtml(b.bestSeason) + '</td><th>Water Clarity</th><td>' + escapeHtml(b.waterClarity) + '</td></tr>');
      htmlParts.push('<tr><th>Biome Sector</th><td>' + escapeHtml(b.biomeTag) + '</td><th>Entry &amp; Rating</th><td>' + escapeHtml(b.feeLabel) + ' | ' + escapeHtml(b.rating) + ' / 5.0</td></tr>');
      htmlParts.push('</table>');
      htmlParts.push('<p><strong>Complete Description:</strong> ' + escapeHtml(b.description) + '</p>');
      htmlParts.push('<p><strong>Economic Tourism Impact:</strong> ' + escapeHtml(b.economicImpact) + '</p>');
      htmlParts.push('<p><strong>Bus &amp; Flight Access:</strong> ' + escapeHtml(b.transitSummary) + '</p>');
      htmlParts.push('<p><strong>Recommended Activities:</strong> ' + escapeHtml(b.activities.join(', ')) + '</p>');
    }

    htmlParts.push('</body></html>');
    return new Blob(['\ufeff', htmlParts.join('\n')], { type: 'application/msword' });
  }

  function triggerBlobDownload(blob, filename) {
    if (global.navigator && global.navigator.msSaveOrOpenBlob) {
      global.navigator.msSaveOrOpenBlob(blob, filename);
      return;
    }
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 500);
  }

  function exportCoastalGuide(options) {
    var data = global.BOB_DATA;
    var fmt = (options && options.format) || 'pdf';
    var scope = (options && options.scope) || 'all';
    var beachId = options && options.beachId;

    var selectedBeaches = data.BEACHES;
    var title = 'BeautyOfBeaches - Complete Global Coastal Guidebook';
    var subtitle = 'All ' + selectedBeaches.length + ' Monitored Shores Across North, South, West & East Zones';
    var fileBase = 'BeautyOfBeaches-Full-Coastal-Guidebook';

    if (beachId) {
      selectedBeaches = data.BEACHES.filter(function (b) { return b.id === beachId; });
      if (selectedBeaches.length) {
        title = selectedBeaches[0].name + ' - Complete Coastal Dossier';
        subtitle = selectedBeaches[0].zoneTag + ' | ' + selectedBeaches[0].location;
        fileBase = 'BeautyOfBeaches-' + selectedBeaches[0].id;
      }
    } else if (scope !== 'all') {
      selectedBeaches = data.BEACHES.filter(function (b) { return b.zone === scope; });
      var zLabel = data.ZONE_LABELS[scope] || scope.toUpperCase();
      title = 'BeautyOfBeaches - ' + zLabel + ' Zone Report';
      subtitle = 'Zone-Wise Coastal Tourism & Telemetry Data Sheet (' + selectedBeaches.length + ' Shores)';
      fileBase = 'BeautyOfBeaches-' + scope + '-zone';
    }

    if (fmt === 'doc') {
      var docBlob = createDocBlob(title, subtitle, selectedBeaches, data.ORG_INFO);
      triggerBlobDownload(docBlob, fileBase + '.doc');
    } else {
      var pdfBlob = createPdfBlob(title, subtitle, selectedBeaches, data.ORG_INFO);
      triggerBlobDownload(pdfBlob, fileBase + '.pdf');
    }
  }

  global.BOB_EXPORTER = {
    exportCoastalGuide: exportCoastalGuide
  };
})(window);

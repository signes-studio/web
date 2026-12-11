/**
 * SIGNES.STUDIO — Files / WeTransfer Transfer Engine Generator
 * Automatically manages /files/[folder-name] routes, zips, expiration dates, and 404 root.
 */

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const rootDir = __dirname;
const filesDir = path.join(rootDir, 'files');
const configFile = path.join(filesDir, 'config.json');

// Ensure files directory exists
if (!fs.existsSync(filesDir)) {
  fs.mkdirSync(filesDir, { recursive: true });
}

// Read configuration
let config = {
  webhookUrl: "",
  studioName: "SIGNES.STUDIO",
  studioEmail: "office@signes.studio",
  studioPhone: "+34 614 459 144",
  defaultBgImage: "/img/portfolio/2451-VICTORIA%20EUGENIA-03%20Galer%C3%ADa.jpg"
};
if (fs.existsSync(configFile)) {
  try {
    config = Object.assign(config, JSON.parse(fs.readFileSync(configFile, 'utf-8')));
  } catch (e) {}
}

// Helper: Format bytes
function formatBytes(bytes) {
  if (bytes === 0) return '0 B';
  if (bytes >= 1024 * 1024) {
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  }
  return (bytes / 1024).toFixed(1) + ' KB';
}

// Helper: Parse Expiration Date from text file
function parseExpiration(text) {
  if (!text) return null;
  const cleaned = text.trim();
  
  // 1. YYYY-MM-DD
  let m = cleaned.match(/(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (m) {
    return new Date(parseInt(m[1]), parseInt(m[2]) - 1, parseInt(m[3]), 23, 59, 59);
  }
  
  // 2. DD/MM/YYYY or DD-MM-YYYY
  m = cleaned.match(/(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/);
  if (m) {
    return new Date(parseInt(m[3]), parseInt(m[2]) - 1, parseInt(m[1]), 23, 59, 59);
  }

  // 3. DD de [mes] de YYYY
  const months = { enero:0, febrero:1, marzo:2, abril:3, mayo:4, junio:5, julio:6, agosto:7, septiembre:8, setiembre:8, octubre:9, noviembre:10, diciembre:11 };
  m = cleaned.toLowerCase().match(/(\d{1,2})\s+de\s+([a-z]+)(?:\s+de)?\s+(\d{4})/);
  if (m && months[m[2]] !== undefined) {
    return new Date(parseInt(m[3]), months[m[2]], parseInt(m[1]), 23, 59, 59);
  }

  return null;
}

// Helper: Get File Type Class
function getFileTypeClass(ext) {
  const e = ext.toLowerCase();
  if (e === 'pdf') return 'pdf';
  if (['dwg', 'dxf'].includes(e)) return 'dwg';
  if (['jpg', 'jpeg', 'png', 'webp', 'tif', 'tiff'].includes(e)) return 'img';
  if (['zip', 'rar', '7z', 'tar', 'gz'].includes(e)) return 'zip';
  if (['doc', 'docx', 'odt'].includes(e)) return 'doc';
  return 'other';
}

// Helper: Generate 404 HTML content
function get404Html() {
  const base404 = path.join(rootDir, '404.html');
  if (fs.existsSync(base404)) {
    return fs.readFileSync(base404, 'utf-8');
  }
  return `<!DOCTYPE html><html><head><meta charset="UTF-8"><title>404 Not Found</title></head><body><h1>404 Not Found</h1></body></html>`;
}

// Helper: Generate WeTransfer Folder HTML Page
function generateFolderHtml(folderName, folderData) {
  const { files, totalFormatted, zipName, zipFormatted, expiration, count } = folderData;

  const filesListHtml = files.map(f => {
    const encodedName = encodeURIComponent(f.name);
    return `            <li class="file-item">
              <div class="file-main">
                <span class="file-icon ${f.typeClass}" aria-hidden="true">${f.ext}</span>
                <div class="file-info">
                  <span class="file-name" title="${f.name}">${f.name}</span>
                  <span class="file-size tabular-nums">${f.formattedSize}</span>
                </div>
              </div>
              <a href="/files/${folderName}/${encodedName}" download="${f.name}" data-filename="${f.name}" target="_blank" rel="noopener" class="file-action-btn" title="Descargar ${f.name}" aria-label="Descargar ${f.name}">
                <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M8 2.5v8.5" />
                  <path d="M4.75 7.75 8 11l3.25-3.25" />
                  <line x1="3" y1="13.5" x2="13" y2="13.5" />
                </svg>
              </a>
            </li>`;
  }).join('\n\n');

  // Quiet editorial expiration note
  let expirationBadgeHtml = '';
  if (expiration && expiration.date) {
    if (expiration.isExpired) {
      expirationBadgeHtml = `
            <p class="expiration-notice expired" title="Esta transferencia ha superado su fecha de caducidad.">
              Enlace caducado el ${expiration.formattedDate}
            </p>`;
    } else if (expiration.daysLeft <= 3) {
      expirationBadgeHtml = `
            <p class="expiration-notice expiring-soon">
              Caduca el ${expiration.formattedDate} (${expiration.daysLeft} ${expiration.daysLeft === 1 ? 'día' : 'días'})
            </p>`;
    } else {
      expirationBadgeHtml = `
            <p class="expiration-notice active">
              Disponible hasta el ${expiration.formattedDate}
            </p>`;
    }
  }

  return `<!--
    SIGNES.STUDIO — Transferencia de archivos (/files/${folderName})
    https://signes.studio · 2026
-->
<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>SIGNES.STUDIO — ${folderName}</title>
  <meta name="description" content="Descarga de archivos para ${folderName} por SIGNES.STUDIO.">

  <!-- Strict Privacy Directives: Private URL, do not index -->
  <meta name="robots" content="noindex, nofollow">
  <meta name="googlebot" content="noindex, nofollow">

  <!-- Open Graph / Link Previews -->
  <meta property="og:title" content="SIGNES.STUDIO — ${folderName}">
  <meta property="og:description" content="Descarga de documentación y archivos por SIGNES.STUDIO.">
  <meta property="og:image" content="https://signes.studio${config.defaultBgImage}">
  <meta property="og:type" content="website">
  <meta property="og:url" content="https://signes.studio/files/${folderName}">

  <!-- Favicons -->
  <link rel="icon" href="/favicon.ico" sizes="48x48">
  <link rel="icon" type="image/svg+xml" href="/favicon.svg">
  <link rel="icon" type="image/png" sizes="48x48" href="/favicon-48x48.png">
  <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png">

  <!-- Editorial & Neo-Grotesk Typography -->
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500&family=Newsreader:ital,opsz,wght@0,6..72,400;1,6..72,400&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="/files/transfer.css?v=2.0">
</head>
<body>

  <header class="site-header">
    <div class="header-inner">
      <div class="brand-group">
        <div class="brand-heading">
          <a href="/" class="brand-home" aria-label="signes.studio home">
            <img src="/img/logo-signes-horizontal.png" alt="signes.studio" class="brand-wordmark" width="300" height="53" decoding="async">
          </a>
        </div>
        <p class="brand-tagline">visual research for architecture</p>
      </div>
    </div>
  </header>

  <main class="transfer-viewport">
    <div class="transfer-container">
      <section class="transfer-card" aria-label="Transferencia de archivos">
        <div class="transfer-frame">

          <div class="card-overview">
            <span class="folder-ref tabular-nums">${folderName}</span>
            <h1 class="transfer-title">Archivos listos para descargar</h1>
            <p class="transfer-meta tabular-nums">
              <span>${count} archivo${count === 1 ? '' : 's'}</span>
              <span class="meta-separator" aria-hidden="true">·</span>
              <span>${totalFormatted}</span>
            </p>${expirationBadgeHtml}
          </div>

          <div class="card-actions">
            <a
              href="/files/${folderName}/${zipName}"
              download="${zipName}"
              class="btn-download-all"
              id="downloadAllBtn"
              title="Descargar todos los archivos comprimidos en un archivo .zip"
            >
              <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M8 2.5v8.5" />
                <path d="M4.75 7.75 8 11l3.25-3.25" />
                <line x1="3" y1="13.5" x2="13" y2="13.5" />
              </svg>
              <span class="tabular-nums">Descargar todo (.zip · ${zipFormatted})</span>
            </a>

            <button type="button" class="btn-copy" id="copyLinkBtn" title="Copiar enlace de descarga">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"></path>
                <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"></path>
              </svg>
              <span>Copiar enlace</span>
            </button>
          </div>

          <div class="card-files-section">
            <ul class="files-list" aria-label="Lista de archivos incluidos">
${filesListHtml}
            </ul>
          </div>
${folderData.uploadUrl ? `
          <div class="card-upload-section">
            <p class="upload-desc">¿Necesitas enviarnos planos, modelos o documentación para este proyecto?</p>
            <a
              href="${folderData.uploadUrl}"
              target="_blank"
              rel="noopener noreferrer"
              class="btn-upload"
              title="Subir archivos directamente a OneDrive"
            >
              <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M8 11V2.5" />
                <path d="M4.75 5.75 8 2.5l3.25 3.25" />
                <line x1="3" y1="13.5" x2="13" y2="13.5" />
              </svg>
              <span>Subir archivos</span>
            </a>
          </div>` : ''}

          <footer class="card-footer">
            <span>Valencia, Spain</span>
            <a href="mailto:${config.studioEmail}" class="footer-link">${config.studioEmail}</a>
          </footer>

        </div>
      </section>
    </div>
  </main>

  <div id="toast" class="toast-msg" role="status" aria-live="polite"></div>

  <script>
    window.__TRANSFER_CONFIG__ = {
      folderName: ${JSON.stringify(folderName)},
      zipName: ${JSON.stringify(zipName)},
      webhookUrl: ${JSON.stringify(config.webhookUrl || "")}
    };
  </script>
  <script src="/files/transfer.js?v=2.0"></script>

  <!-- RADAR DEFINITIVO DE STATCOUNTER (Limpio y Unificado) -->
  <script type="text/javascript">
    var sc_project=13335344;
    var sc_invisible=1;
    var sc_security="6cdc1586";
  </script>
  <script type="text/javascript" src="https://www.statcounter.com/counter/counter.js" async></script>
  <noscript>
    <div class="statcounter">
      <a title="Web Analytics" href="https://statcounter.com/" target="_blank">
        <img class="statcounter" src="https://c.statcounter.com/13335344/0/6cdc1586/1/" alt="Web Analytics" referrerPolicy="no-referrer-when-downgrade">
      </a>
    </div>
  </noscript>
</body>
</html>`;
}

// MAIN BUILD EXECUTION
function buildAllTransfers() {
  console.log('====================================================');
  console.log('  SIGNES.STUDIO — Files Transfer Engine Builder     ');
  console.log('====================================================\n');

  // 1. Generate 404 for Root /files (files/index.html & files.html)
  const notFoundHtml = get404Html();
  fs.writeFileSync(path.join(filesDir, 'index.html'), notFoundHtml, 'utf-8');
  fs.writeFileSync(path.join(rootDir, 'files.html'), notFoundHtml, 'utf-8');
  console.log('[404] Configured files/index.html and files.html -> Returns 404 on /files\n');

  // 2. Discover all subfolders in files/
  const items = fs.readdirSync(filesDir, { withFileTypes: true });
  const subfolders = items
    .filter(dirent => dirent.isDirectory())
    .map(dirent => dirent.name)
    .filter(name => !name.startsWith('.') && name !== 'node_modules');

  if (subfolders.length === 0) {
    console.log('No transfer folders found in /files.');
    return;
  }

  const ignoredExtensions = ['.zip', '.html', '.css', '.js', '.json', '.map'];
  const expirationFilenames = ['caducidad.txt', 'expires.txt', 'vencimiento.txt', 'fecha.txt', 'info.txt'];
  const uploadFilenames = ['subidas.txt', 'upload.txt', 'onedrive.txt', 'subir.txt'];

  const now = new Date();
  const summaryReport = [];

  for (const folder of subfolders) {
    const currentFolderDir = path.join(filesDir, folder);
    console.log(`Processing folder: "${folder}"...`);

    // Check expiration file
    let expiration = null;
    for (const expFile of expirationFilenames) {
      const expPath = path.join(currentFolderDir, expFile);
      if (fs.existsSync(expPath)) {
        const text = fs.readFileSync(expPath, 'utf-8');
        const parsedDate = parseExpiration(text);
        if (parsedDate) {
          const isExpired = now.getTime() > parsedDate.getTime();
          const daysLeft = Math.ceil((parsedDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
          const formattedDate = parsedDate.toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' });
          expiration = {
            raw: text.trim(),
            date: parsedDate.toISOString(),
            isExpired,
            daysLeft,
            formattedDate
          };
          break;
        }
      }
    }

    // Check upload URL file (e.g. OneDrive Request link)
    let uploadUrl = null;
    for (const upFile of uploadFilenames) {
      const upPath = path.join(currentFolderDir, upFile);
      if (fs.existsSync(upPath)) {
        const text = fs.readFileSync(upPath, 'utf-8');
        const validLine = text.split('\n')
          .map(l => l.trim())
          .filter(l => l && !l.startsWith('#') && !l.startsWith('//'))
          .find(l => /^https?:\/\//i.test(l));
        if (validLine) {
          uploadUrl = validLine.match(/https?:\/\/[^\s]+/)[0];
          break;
        }
      }
    }

    // List downloadable files
    const allFiles = fs.readdirSync(currentFolderDir).filter(name => {
      if (name.startsWith('.') || name === 'Thumbs.db') return false;
      const ext = path.extname(name).toLowerCase();
      if (ignoredExtensions.includes(ext)) return false;
      if (expirationFilenames.includes(name.toLowerCase())) return false;
      if (uploadFilenames.includes(name.toLowerCase())) return false;
      const full = path.join(currentFolderDir, name);
      return fs.statSync(full).isFile();
    }).sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }));

    if (allFiles.length === 0) {
      console.warn(` [!] Warning: Folder "${folder}" has no files to download.`);
      continue;
    }

    let totalBytes = 0;
    const fileEntries = allFiles.map(name => {
      const full = path.join(currentFolderDir, name);
      const size = fs.statSync(full).size;
      totalBytes += size;
      const ext = path.extname(name).toLowerCase().replace('.', '').toUpperCase() || 'FILE';
      return {
        name,
        size,
        formattedSize: formatBytes(size),
        ext,
        typeClass: getFileTypeClass(ext)
      };
    });

    const totalFormatted = formatBytes(totalBytes);
    const zipName = `${folder}.zip`;
    const zipPath = path.join(currentFolderDir, zipName);

    // Create zip archive
    console.log(` -> Compressing ${allFiles.length} file(s) into ${zipName}...`);
    const isWindows = process.platform === 'win32';
    if (isWindows) {
      const ps1 = path.join(rootDir, 'zip-folder.ps1');
      execSync(`powershell -NoProfile -ExecutionPolicy Bypass -File "${ps1}" -SourceFolder "${currentFolderDir}" -DestinationZip "${zipPath}"`, { stdio: 'inherit' });
    } else {
      const fileArgs = allFiles.map(f => `"${f}"`).join(' ');
      execSync(`cd "${currentFolderDir}" && zip -q "${zipName}" ${fileArgs}`, { stdio: 'inherit' });
    }

    const zipSize = fs.existsSync(zipPath) ? fs.statSync(zipPath).size : 0;
    const zipFormatted = formatBytes(zipSize);

    // Generate HTML for folder
    const folderData = {
      files: fileEntries,
      count: fileEntries.length,
      totalBytes,
      totalFormatted,
      zipName,
      zipSize,
      zipFormatted,
      expiration,
      uploadUrl
    };

    const folderHtml = generateFolderHtml(folder, folderData);
    
    // Save files/[folder]/index.html (for /files/folder/)
    fs.writeFileSync(path.join(currentFolderDir, 'index.html'), folderHtml, 'utf-8');
    
    // Save files/[folder].html (for /files/folder without trailing slash)
    fs.writeFileSync(path.join(filesDir, `${folder}.html`), folderHtml, 'utf-8');

    // Save info.json
    fs.writeFileSync(path.join(currentFolderDir, 'info.json'), JSON.stringify({
      folder,
      updatedAt: new Date().toISOString(),
      ...folderData
    }, null, 2), 'utf-8');

    console.log(` -> Generated: /files/${folder} (${fileEntries.length} archivos, zip: ${zipFormatted}, subidas: ${uploadUrl ? 'OneDrive' : 'no'})\n`);

    summaryReport.push({
      folder,
      url: `https://signes.studio/files/${folder}`,
      filesCount: fileEntries.length,
      size: totalFormatted,
      zipSize: zipFormatted,
      expiration: expiration 
        ? (expiration.isExpired ? `⚠️ CADUCADO (${expiration.formattedDate})` : `Activo (hasta ${expiration.formattedDate}, quedan ${expiration.daysLeft} d)`)
        : 'Sin caducidad',
      subidasOneDrive: uploadUrl ? '✅ Activado' : 'No'
    });
  }

  // Update _headers if needed
  updateHeadersFile();

  // Print Summary Table
  console.log('====================================================');
  console.log('                 TRANSFER DASHBOARD                 ');
  console.log('====================================================');
  console.table(summaryReport);
  console.log('Root URL: https://signes.studio/files -> Shows 404 (Hidden directory)');
  console.log('All routes generated successfully!\n');
}

// Helper: Ensure _headers includes /files rules
function updateHeadersFile() {
  const headersPath = path.join(rootDir, '_headers');
  if (!fs.existsSync(headersPath)) return;
  let headers = fs.readFileSync(headersPath, 'utf-8');

  const filesRules = [
    '/files',
    '  X-Robots-Tag: noindex, nofollow',
    '',
    '/files/*',
    '  X-Robots-Tag: noindex, nofollow',
    '',
    '/files.html',
    '  X-Robots-Tag: noindex, nofollow'
  ].join('\n');

  if (!headers.includes('/files/*')) {
    headers = headers.trim() + '\n\n' + filesRules + '\n';
    fs.writeFileSync(headersPath, headers, 'utf-8');
    console.log('Updated _headers with /files/* privacy directives.');
  }
}

// Run builder
buildAllTransfers();

// Maciota Technical SEO - Native Messaging Host (Windows/Node.js)
// Zero-dependency on-demand runner: spawned by Chrome only when the user executes a script.

const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const MAX_OUTPUT_BYTES = 60 * 1024; // Keep well below Chrome's 1 MB native messaging limit

function sendMessage(msg) {
  const json = Buffer.from(JSON.stringify(msg), 'utf8');
  const header = Buffer.alloc(4);
  header.writeUInt32LE(json.length, 0);
  process.stdout.write(Buffer.concat([header, json]));
}

function truncateText(str, maxBytes = MAX_OUTPUT_BYTES) {
  if (!str) return '';
  const buf = Buffer.from(str, 'utf8');
  if (buf.length <= maxBytes) return str;
  return buf.subarray(0, maxBytes).toString('utf8') + '\n...[saída truncada]';
}

function handleMessage(msg) {
  if (!msg || typeof msg !== 'object') {
    sendMessage({ ok: false, error: 'Mensagem inválida.' });
    process.exit(0);
    return;
  }

  if (msg.action === 'ping') {
    sendMessage({
      ok: true,
      version: '1.0.0',
      platform: process.platform,
      nodeVersion: process.version
    });
    process.exit(0);
    return;
  }

  if (msg.action === 'run') {
    const command = String(msg.command || '').trim();
    if (!command) {
      sendMessage({ ok: false, error: 'Comando vazio.' });
      process.exit(0);
      return;
    }

    const workingDir = msg.workingDir ? String(msg.workingDir).trim() : '';
    const mode = msg.mode === 'capture' ? 'capture' : 'terminal';

    if (workingDir && !fs.existsSync(workingDir)) {
      sendMessage({ ok: false, error: `Diretório não encontrado: ${workingDir}` });
      process.exit(0);
      return;
    }

    // Optional: write URLs config file (e.g. config/urls.txt) before executing
    if (msg.urlsFilePath && typeof msg.urlsFileContent === 'string') {
      try {
        const baseDir = workingDir || process.cwd();
        const targetFile = path.resolve(baseDir, String(msg.urlsFilePath).trim());
        fs.mkdirSync(path.dirname(targetFile), { recursive: true });
        fs.writeFileSync(targetFile, msg.urlsFileContent, 'utf8');
      } catch (err) {
        sendMessage({ ok: false, error: `Falha ao gravar arquivo de URLs: ${err.message}` });
        process.exit(0);
        return;
      }
    }

    if (mode === 'terminal') {
      try {
        const fullCmd = workingDir ? `cd /d "${workingDir}" && ${command}` : command;
        const child = spawn('cmd.exe', ['/c', 'start', '"Maciota Script Runner"', 'cmd.exe', '/k', fullCmd], {
          detached: true,
          stdio: 'ignore',
          windowsHide: false
        });
        child.unref();
        sendMessage({ ok: true, launched: true, mode: 'terminal' });
      } catch (err) {
        sendMessage({ ok: false, error: err.message });
      }
      process.exit(0);
      return;
    }

    // Capture mode: execute silently and return stdout/stderr
    let stdout = '';
    let stderr = '';
    let finished = false;

    const child = spawn(command, {
      cwd: workingDir || undefined,
      shell: true,
      windowsHide: true
    });

    const timeout = setTimeout(() => {
      if (finished) return;
      finished = true;
      try { child.kill(); } catch (_) {}
      sendMessage({
        ok: false,
        mode: 'capture',
        error: 'Tempo limite excedido (120s). Para scripts longos ou interativos, use o modo Terminal Interativo.',
        stdout: truncateText(stdout),
        stderr: truncateText(stderr)
      });
      process.exit(0);
    }, 120000);

    if (msg.stdinInput && child.stdin) {
      try {
        child.stdin.write(String(msg.stdinInput));
        child.stdin.end();
      } catch (_) {}
    }

    if (child.stdout) {
      child.stdout.on('data', (chunk) => {
        if (Buffer.byteLength(stdout, 'utf8') < MAX_OUTPUT_BYTES) {
          stdout += chunk.toString('utf8');
        }
      });
    }

    if (child.stderr) {
      child.stderr.on('data', (chunk) => {
        if (Buffer.byteLength(stderr, 'utf8') < MAX_OUTPUT_BYTES) {
          stderr += chunk.toString('utf8');
        }
      });
    }

    child.on('error', (err) => {
      if (finished) return;
      finished = true;
      clearTimeout(timeout);
      sendMessage({
        ok: false,
        mode: 'capture',
        error: err.message,
        stdout: truncateText(stdout),
        stderr: truncateText(stderr)
      });
      process.exit(0);
    });

    child.on('close', (code) => {
      if (finished) return;
      finished = true;
      clearTimeout(timeout);
      sendMessage({
        ok: code === 0,
        mode: 'capture',
        exitCode: code,
        stdout: truncateText(stdout),
        stderr: truncateText(stderr)
      });
      process.exit(0);
    });
    return;
  }

  sendMessage({ ok: false, error: `Ação desconhecida: ${msg.action}` });
  process.exit(0);
}

// Read 4-byte length-prefixed Native Messaging frame from stdin
let buffer = Buffer.alloc(0);
process.stdin.on('data', (chunk) => {
  buffer = Buffer.concat([buffer, chunk]);
  if (buffer.length >= 4) {
    const msgLen = buffer.readUInt32LE(0);
    if (buffer.length >= 4 + msgLen) {
      const payload = buffer.subarray(4, 4 + msgLen).toString('utf8');
      buffer = buffer.subarray(4 + msgLen);
      try {
        handleMessage(JSON.parse(payload));
      } catch (err) {
        sendMessage({ ok: false, error: `JSON inválido: ${err.message}` });
        process.exit(0);
      }
    }
  }
});

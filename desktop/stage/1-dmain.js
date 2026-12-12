const { app, BrowserWindow, ipcMain, shell, Menu, dialog } = require('electron');
const fs = require('fs'); const path = require('path');
const KEEP = 30;
const LEGACY_ROOT = path.join(app.getPath('documents'), 'MizanPro');
const NEW_ROOT = path.join(app.getPath('documents'), 'DaftarPro');
// نقل مرة واحدة: لو الفولدر الجديد فاضي/مش موجود والفولدر القديم فيه بيانات، ننسخ البيانات للجديد
// ونسيب القديم زي ما هو (وبنسميه MizanPro-backup) كنسخة احتياطية. مفيش حذف لأي بيانات.
function migrateDataOnce() {
  try {
    const hasData = (d) => { try { return fs.existsSync(d) && fs.readdirSync(d).length > 0; } catch (e) { return false; } };
    if (!hasData(LEGACY_ROOT) || hasData(NEW_ROOT)) return NEW_ROOT;
    fs.mkdirSync(NEW_ROOT, { recursive: true });
    const copyDir = (a, b) => {
      fs.mkdirSync(b, { recursive: true });
      for (const it of fs.readdirSync(a, { withFileTypes: true })) {
        const s1 = path.join(a, it.name), d1 = path.join(b, it.name);
        if (it.isDirectory()) copyDir(s1, d1);
        else if (!fs.existsSync(d1)) { try { fs.copyFileSync(s1, d1); } catch (e) {} }
      }
    };
    copyDir(LEGACY_ROOT, NEW_ROOT);
    try { fs.writeFileSync(path.join(NEW_ROOT, 'MIGRATION.txt'), 'اتنسخ من ' + LEGACY_ROOT + ' في ' + new Date().toISOString() + '\nالنسخة القديمة اتسابت في ' + LEGACY_ROOT + '-backup\n'); } catch (e) {}
    const bk = LEGACY_ROOT + '-backup';
    try { if (!fs.existsSync(bk)) fs.renameSync(LEGACY_ROOT, bk); } catch (e) {}
  } catch (e) { /* نكمل بالفولدر الموجود */ }
  return NEW_ROOT;
}
const root = process.env.MIZAN_DATA || migrateDataOnce();
// Keep the Electron profile (saved session, UI prefs) in a stable folder that does NOT follow the product name,
// so renaming the app never logs the user out or resets their preferences.
try { app.setPath('userData', path.join(app.getPath('appData'), 'Mizan Pro')); } catch (e) { /* keep default */ }
// الاسم الظاهر للتطبيق «دفتر برو» (عنوان النافذة وشريط المهام) — مستقل عن اسم ملف التنصيب.
try { app.setName('دفتر برو'); } catch (e) { /* ignore */ }
// اختصار «دفتر برو» على سطح المكتب وفي قائمة ابدأ أول مرة يفتح البرنامج.
function ensureShortcut() {
    if (process.platform !== 'win32') return;
    try {
        const opts = { target: process.execPath, args: '', description: 'دفتر برو — برنامج محاسبي', icon: process.execPath, iconIndex: 0, appUserModelId: 'com.mizanpro.desktop' };
        const lnk = path.join(app.getPath('desktop'), 'دفتر برو.lnk');
        const startDir = path.join(app.getPath('appData'), 'Microsoft', 'Windows', 'Start Menu', 'Programs');
        const lnk2 = path.join(startDir, 'دفتر برو.lnk');
        if (!fs.existsSync(lnk)) shell.writeShortcutLink(lnk, 'create', opts);
        if (!fs.existsSync(lnk2)) shell.writeShortcutLink(lnk2, 'create', opts);
    } catch (e) { /* الاختصار تحسين شكلي، لو فشل البرنامج بيفتح عادي */ }
}

const FILE = path.join(root, 'mizan-data.mizan'), BK = path.join(root, 'Backups');
let err = '', lastSave = '', mirrorErr = '', mirrorLast = '', mirrorTick = 0;
const CFG = path.join(root, 'config.json');
const cfg = () => { try { return JSON.parse(fs.readFileSync(CFG, 'utf8')); } catch { return {}; } };
const setCfg = (o) => fs.writeFileSync(CFG, JSON.stringify({ ...cfg(), ...o }));
const day = () => new Date().toISOString().slice(0, 10);
fs.mkdirSync(BK, { recursive: true });
const backups = () => fs.readdirSync(BK).filter((n) => /^mizan-backup-\d{4}-\d{2}-\d{2}\.mizan$/.test(n)).sort();
function writeBackup(text, force) {
  const nm = `mizan-backup-${day()}.mizan`, p = path.join(BK, nm);
  if (!force && fs.existsSync(p)) return;
  fs.writeFileSync(p, text);
  const all = backups(); while (all.length > KEEP) fs.unlinkSync(path.join(BK, all.shift()));
}
// Second folder (USB or another drive): dated copies like Backups, plus the latest book at most once a minute. A missing drive only shows a message, it never blocks saving.
function mirror(text, force, daily) {
  const md = cfg().mirror; if (!md || !text) return;
  try {
    if (!fs.existsSync(md)) throw new Error('المجلد التاني مش موجود (الفلاشة مش موصلة؟)');
    if (daily) { const nm = `mizan-backup-${day()}.mizan`; if (force || !fs.existsSync(path.join(md, nm))) { fs.writeFileSync(path.join(md, nm), text); const all = fs.readdirSync(md).filter((n) => /^mizan-backup-\d{4}-\d{2}-\d{2}\.mizan$/.test(n)).sort(); while (all.length > KEEP) fs.unlinkSync(path.join(md, all.shift())); } }
    if (force || Date.now() - mirrorTick > 60000) { fs.writeFileSync(path.join(md, 'mizan-latest.mizan'), text); mirrorTick = Date.now(); }
    mirrorErr = ''; mirrorLast = new Date().toISOString();
  } catch (e) { mirrorErr = String(e.message || e); }
}
function save(text) {
  try {
    if (!text || text.length < 20) return;
    const tmp = FILE + '.tmp'; fs.writeFileSync(tmp, text);
    if (fs.existsSync(FILE)) fs.copyFileSync(FILE, FILE + '.prev');
    fs.renameSync(tmp, FILE); lastSave = new Date().toISOString(); err = '';
    writeBackup(text, false); mirror(text, false, true);
  } catch (e) { err = String(e.message || e); }
}
ipcMain.on('mz-load', (e) => { try { e.returnValue = fs.existsSync(FILE) ? fs.readFileSync(FILE, 'utf8') : ''; } catch (x) { err = String(x.message); e.returnValue = ''; } });
ipcMain.on('mz-save', (e, t) => save(t));
ipcMain.handle('mz-info', () => { const b = backups(); return { file: FILE, backups: BK, size: fs.existsSync(FILE) ? fs.statSync(FILE).size : 0, count: b.length, last: b[b.length - 1] || '', err, lastSave, mirror: cfg().mirror || '', mirrorErr, mirrorLast }; });
ipcMain.handle('mz-open', () => shell.openPath(root));
ipcMain.handle('mz-backup', (e, t) => { writeBackup(t, true); mirror(t, true, true); return true; });
ipcMain.handle('mz-pick-mirror', async () => { const r = await dialog.showOpenDialog({ title: 'اختر فولدر النسخة التانية (فلاشة أو درايف)', properties: ['openDirectory', 'createDirectory'] }); if (r.canceled || !r.filePaths[0]) return false; setCfg({ mirror: r.filePaths[0] }); try { mirror(fs.readFileSync(FILE, 'utf8'), true, true); } catch (e) { mirrorErr = String(e.message || e); } return true; });
ipcMain.handle('mz-export', async (e, t) => {
  if (!t || t.length < 20) throw new Error('مفيش بيانات للنسخ');
  const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
  let target = process.env.MIZAN_TEST_SAVE || '';
  if (!target) { const r = await dialog.showSaveDialog({ title: 'احفظ نسخة احتياطية في المكان اللي تختاره (فلاشة مثلا)', defaultPath: `mizan-backup-${stamp}.mizan`, filters: [{ name: 'نسخة ميزان', extensions: ['mizan'] }] }); if (r.canceled || !r.filePath) return ''; target = r.filePath; }
  fs.writeFileSync(target, t); return target;
});
ipcMain.handle('mz-clear-mirror', () => { setCfg({ mirror: '' }); mirrorErr = ''; return true; });
// ---- License: offline signed key bound to this computer's code. Free, but a determined person can patch the app (see readme).
const crypto = require('crypto');
const PUB = process.env.MIZAN_LIC_SELFTEST && process.env.MIZAN_TEST_PUB ? process.env.MIZAN_TEST_PUB : 'MCowBQYDK2VwAyEAFdrsBzeelc8DBlN7MlqJVzJzJRY2Vwe9gWaIC7hPyNM=';
const LIC = path.join(root, 'license.key');
function rawId() {
  try {
    const cp = require('child_process');
    if (process.platform === 'win32') { const o = cp.execSync('reg query HKLM\\SOFTWARE\\Microsoft\\Cryptography /v MachineGuid', { encoding: 'utf8' }); const m = o.match(/MachineGuid\s+REG_SZ\s+(\S+)/); if (m) return m[1]; }
    else if (process.platform === 'darwin') { const o = cp.execSync('ioreg -rd1 -c IOPlatformExpertDevice', { encoding: 'utf8' }); const m = o.match(/IOPlatformUUID" = "([^"]+)/); if (m) return m[1]; }
    else return fs.readFileSync('/etc/machine-id', 'utf8').trim();
  } catch (e) {}
  return require('os').hostname();
}
const machineCode = () => { const h = crypto.createHash('sha256').update('mizan|' + rawId()).digest('hex').slice(0, 16).toUpperCase(); return h.match(/.{4}/g).join('-'); };
function checkKey(k) {
  try {
    k = String(k || '').trim(); if (!k.startsWith('MZ1-')) return false;
    const [a, b] = k.slice(4).split('.'); const pl = Buffer.from(a, 'base64url');
    const ok = crypto.verify(null, pl, crypto.createPublicKey({ key: Buffer.from(PUB, 'base64'), format: 'der', type: 'spki' }), Buffer.from(b, 'base64url'));
    const p = JSON.parse(pl.toString());
    const mm = p && p.m;
    return ok && (!mm || mm === '*' || mm === machineCode());
  } catch (e) { return false; }
}
// license.key holds either a raw key or {k,m}: the key plus the machine code it was first activated on (one computer).
const licensed = () => { try {
  const raw = fs.readFileSync(LIC, 'utf8').trim();
  let k = raw, bound = '';
  if (raw.startsWith('{')) { const r = JSON.parse(raw); k = r.k || ''; bound = r.m || ''; }
  if (!checkKey(k)) return false;
  return !bound || bound === machineCode();
} catch (e) { return false; } };
function askLicense() {
  return new Promise((res) => {
    const w = new BrowserWindow({ width: 560, height: 420, title: 'دفتر برو - تفعيل - المصطفى للمحاسبة', autoHideMenuBar: true, resizable: false, webPreferences: { nodeIntegration: true, contextIsolation: false } });
    const code = machineCode();
    const html = '<!doctype html><meta charset=utf-8><body dir=rtl style="font-family:Segoe UI,Tahoma,sans-serif;margin:0;padding:26px;background:#faf7f2;color:#2b2118"><h2 style="margin:0 0 4px">تفعيل دفتر برو</h2><p style="margin:0 0 12px;color:#9a6b2f;font-weight:700">المصطفى للمحاسبة · Al Mostafa for Accounting</p><p style="margin:0 0 14px;color:#6b5d4f">البرنامج محتاج مفتاح تفعيل خاص بالجهاز ده. ابعت الكود ده لصاحب البرنامج وهيبعتلك المفتاح.</p><div style="background:#fff;border:1px solid #e0d6c8;border-radius:10px;padding:12px;font:700 20px Consolas,monospace;text-align:center;letter-spacing:2px;direction:ltr" id=c title="اضغط للنسخ">' + code + '</div><p style="margin:14px 0 6px">مفتاح التفعيل:</p><textarea id=k rows=4 style="width:100%;box-sizing:border-box;direction:ltr;font:13px Consolas,monospace;border:1px solid #cdbfae;border-radius:8px;padding:8px"></textarea><div id=m style="color:#b3261e;min-height:22px;margin:6px 0"></div><button id=b style="background:#9a6b2f;color:#fff;border:0;border-radius:8px;padding:10px 26px;font-size:15px;cursor:pointer">تفعيل</button> <button id=x style="background:#eee;border:0;border-radius:8px;padding:10px 18px;font-size:15px;cursor:pointer">إغلاق</button><script>const {ipcRenderer,clipboard}=require("electron");document.getElementById("c").onclick=()=>clipboard.writeText(document.getElementById("c").textContent);document.getElementById("x").onclick=()=>ipcRenderer.send("lic-close");document.getElementById("b").onclick=async()=>{const r=await ipcRenderer.invoke("lic-try",document.getElementById("k").value);if(!r)document.getElementById("m").textContent="المفتاح غلط أو مش للجهاز ده."}</script>';
    let done = false; const fin = (v) => { if (done) return; done = true; ipcMain.removeHandler('lic-try'); ipcMain.removeAllListeners('lic-close'); res(v); try { w.destroy(); } catch (e) {} };
    ipcMain.handle('lic-try', (e, k) => { if (!checkKey(k)) return false; fs.writeFileSync(LIC, JSON.stringify({ k: String(k).trim(), m: machineCode() })); fin(true); return true; });
    ipcMain.on('lic-close', () => fin(false)); w.on('closed', () => fin(false));
    w.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
  });
}
// Every launch: the user must choose the backup folder (mandatory). Cancel asks again; the only way out is quitting.
async function askBackupFolder() {
  const t = process.env.MIZAN_TEST_PICK; if (t) { fs.mkdirSync(t, { recursive: true }); setCfg({ mirror: t }); return true; }
  for (;;) {
    const prev = cfg().mirror || '';
    const r = await dialog.showOpenDialog({ title: 'اختر مكان النسخة الاحتياطية (فلاشة أو درايف) - إجباري', defaultPath: prev && fs.existsSync(prev) ? prev : undefined, buttonLabel: 'اختيار', properties: ['openDirectory', 'createDirectory'] });
    if (!r.canceled && r.filePaths[0]) { setCfg({ mirror: r.filePaths[0] }); return true; }
    const b = await dialog.showMessageBox({ type: 'warning', buttons: ['اختيار المكان', 'إغلاق البرنامج'], defaultId: 0, cancelId: 1, title: 'دفتر برو', message: 'لازم تختار مكان النسخة الاحتياطية قبل ما تبدأ الشغل.' });
    if (b.response === 1) return false;
  }
}
app.whenReady().then(async () => {
    ensureShortcut();
  Menu.setApplicationMenu(null);
  if (process.env.MIZAN_LIC_SELFTEST) { fs.writeFileSync(process.env.MIZAN_LIC_SELFTEST, JSON.stringify({ machine: machineCode(), licensed: licensed() })); app.quit(); return; }
  if (!licensed() && !(await askLicense())) { app.quit(); return; }
  if (!(await askBackupFolder())) { app.quit(); return; }
  try { mirror(fs.existsSync(FILE) ? fs.readFileSync(FILE, 'utf8') : '', true, true); } catch (e) {}
  const w = new BrowserWindow({ width: 1366, height: 850, title: 'دفتر برو \u2014 \u0627\u0644\u0645\u0635\u0637\u0641\u0649 \u0644\u0644\u0645\u062D\u0627\u0633\u0628\u0629', autoHideMenuBar: true, icon: path.join(__dirname, 'app', 'icon-512.png'), webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false } });
  w.loadFile(path.join(__dirname, 'app', 'index.html'));
  w.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
});
app.on('window-all-closed', () => app.quit());

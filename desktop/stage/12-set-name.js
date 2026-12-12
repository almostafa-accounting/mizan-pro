// بعد تنصيب الحزم، نظبط اسم المنتج على «دفتر برو» قبل ما electron-builder يشتغل.
// الـ workflow بيكتب build.productName = "Mizan Pro" في package.json، والسكربت ده بيعدّله
// من غير ما نلمس ملف الـ workflow نفسه.
const fs = require('fs');
const path = 'package.json';
try {
    const p = JSON.parse(fs.readFileSync(path, 'utf8'));
    p.build = p.build || {};
    p.build.productName = 'دفتر برو';
    p.build.executableName = 'Mizan Pro'; // اسم ملف التنفيذ يفضل ASCII عشان NSIS
    p.build.nsis = Object.assign({}, p.build.nsis, { shortcutName: 'دفتر برو' });
    fs.writeFileSync(path, JSON.stringify(p, null, 1));
    console.log('productName set to:', p.build.productName, '| shortcut:', p.build.nsis.shortcutName);
} catch (e) {
    console.error('set-name failed:', e && e.message);
    process.exit(1);
}

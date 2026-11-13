# استيراد المشروع إلى Google AI Studio عبر GitHub

هذا المستودع هو النسخة المصدرية الكاملة لمشروع **بصمة السور — Surah Fingerprint Lab**.
يوضّح هذا الملف كيف ترفعه إلى GitHub ثم تستورده في AI Studio Build.

## 1) لماذا GitHub؟

`AI Studio Build` يرفض المشاريع التي تتجاوز **100 ملف** عند الاستيراد المباشر
(ZIP أو محرّر الملفات)، ورسالة الخطأ تكون `Failed to save app`.
المشروع المصدرية فيه **~354 ملفًا**، لذا لا يمكن رفعه كـ ZIP.

مسار GitHub يدعم **مزامنة ثنائية الاتجاه**: تستورد الكود مرة واحدة ثم تدفع
أو تسحب التعديلات من وإلى المستودع.

## 2) إنشاء المستودع ورفعه

أنشئ مستودعًا فارغًا (بدون README أو .gitignore) على GitHub، ثم:

```bash
git remote add origin https://github.com/<USER>/<REPO>.git
git branch -M main
git push -u origin main
```

إذا طُلب تسجيل الدخول، استخدم Personal Access Token بدل كلمة المرور،
أو نفّذ `git push` عبر Git Credential Manager.

## 3) الاستيراد في AI Studio

1. افتح **AI Studio → Build**.
2. من قائمة **Add files (+)** في مربّع الإدخال اختر **Import from GitHub**.
3. اختر المستودع والفرع `main`، ثم انتظر نسخ الملفات.
4. إن ظهر `Failed to save app` مرة أخرى، فالحدّ (100 ملف) ما زال مطبَّقًا على
   الاستيراد. استخدم الفرع البديل الموضّح أدناه.

## 4) الفرع البديل: `aistudio-lite`

يحتوي على **11 ملفًا فقط** — حزمة التطبيق المبنية (`npm run build`) مع
`index.html` والخطوط و`package.json` و`vite.config.ts`. يُستورد دائمًا بنجاح
ويشغّل التطبيق كاملًا، لكنه **غير قابل للتحرير** كشيفرة مصدرية.

```bash
git checkout aistudio-lite
```

ثم استورده في AI Studio بنفس طريقة الخطوة 3.

## 5) الملفات المستبعدة من Git

ليست جزءًا من الشيفرة، وتبقى في المشروع المحلي وفي أرشيف النسخ الاحتياطي:

- `node_modules/`, `dist/`, `.aistudio/` — ناتج التثبيت والبناء ومساحة عمل AI Studio.
- `/assets/`, `/public/assets/`, `/public/data/` — لقطات تدقيق وتقارير، غير مستخدمة في التطبيق.
- `audit_*.json`, `patch_cumulative.py`, `bun.lock` — ملفات مؤقتة/أدوات.

الملفات المستخدمة فعليًا في التشغيل هي: `src/` كاملًا، `tests/`، `scripts/`،
`public/fonts/`، `index.html`، `package.json`، `package-lock.json`،
`vite.config.ts`، `tsconfig.json`، وملفات التوثيق.

## 6) التشغيل محليًا

```bash
npm ci
npm run dev      # http://localhost:5173
npm run build
npm test         # 504/530 ناجحة؛ 26 إخفاقًا موثّقًا في KNOWN_ISSUES.md
```

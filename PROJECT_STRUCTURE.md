# هيكل المشروع (Project structure)

```
src/
  app/                    الصفحات بس (expo-router): كل ملف = صفحة
    _layout.tsx             الإطار العام + AppProvider
    index.tsx               الصفحة الرئيسية (Home)
    settings.tsx            الإعدادات
    settings-advanced.tsx   إعدادات متقدمة
    settings-background.tsx صورة الخلفية
    settings-similar.tsx    الأغاني المتشابهة
  features/home/          كل اللي بيخص الصفحة الرئيسية
    helpers.ts              ثوابت ودوال صغيرة وأنواع (Tab, Sheet, ...)
    styles.ts               الأنماط (makeStyles)
  store/app.tsx           حالة التطبيق: المكتبة، التشغيل، الحفظ، Undo
  theme/theme.ts          ألوان التطبيق (بتتحسب من اللون المختار)
  components/             عناصر مشتركة
    controls.tsx            Tap (اهتزاز) و Slider و Toggle
    colorpicker.tsx         منتقي الألوان (Grid / Spectrum / Sliders)
    page.tsx                هيدر وكروت صفحات الإعدادات + رسالة Undo
    backdrop.tsx            طبقات صورة الخلفية
    intro.tsx               أنيميشن فتح التطبيق (الصورة نفسها)
  utils/
    id3.ts                  قراءة العنوان والفنان وصورة الغلاف من ملفات MP3
    similar.ts              البحث عن الأغاني المتشابهة
assets/brand/note.png     أيقونة التطبيق وشاشة البداية (نفس الصورة)
.github/workflows/build-ios.yml   بناء ملف الـ IPA على GitHub
```

القاعدة: الصفحة تستورد من `features` و`store` و`components` و`theme`، والعكس لا. ومفيش ملف جوه `app/` غير الصفحات.

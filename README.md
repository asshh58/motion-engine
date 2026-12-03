# Motion Engine — محرك الموشن جرافيك الحتمي

محرك موشن جرافيك مبني بـ **HTML5 Canvas + ES Modules** يجمع خلاصة أفضل الأفكار من:
- **HyperFrames & Remotion:** ساعة حتمية (`VirtualClock`) تضمن مطابقة كل إطار عند المعاينة والتصدير.
- **Motion Canvas & OneTake:** نظام كاميرا افتراضية مستمرة (`Virtual Camera Rig`) + تسلسل حركي واضح.
- **GSAP & Motion:** منحنيات حركة احترافية (`Cubic Bezier`) وفيزياء نابضية تحليلية (`Analytical Spring`).
- **Lemo-Opuscar & mg-styles-15:** حزمة أنماط بصرية جاهزة (`STYLE_PRESETS`) + دليل جودة (`STYLE.md`).
- **Rough.js:** أشكال مرسومة يدوياً حتمية (`rough-rect`, `rough-circle`, `rough-line`).
- **librosa & WhisperX:** تزامن النبض (`Beat Pulse`) والترجمة المتزامنة كلمة بكلمة (`captions`) + مؤثرات صوتية برمجية (`ProceduralAudioBus`).

## التشغيل الفوري (بدون أي حزم خارجية)
```sh
sh bin/serve.sh 8787
```
ثم افتح المتصفح على:
`http://127.0.0.1:8787/studio/`

## التصدير إلى MP4 عبر الطرفية (يتطلب Node.js + Chrome + FFmpeg)
```sh
node cli/render.mjs --demo arabic-launch --out output/arabic-launch.mp4
```

## هيكل المشروع
- `src/core/`: النواة (`clock.js`, `easing.js`, `camera.js`, `audio.js`, `presets.js`, `scene.js`, `renderer.js`, `seed.js`).
- `src/demos/`: مشاهد استعراضية جاهزة.
- `studio/`: واجهة الاستوديو التفاعلية (معاينة، Timeline، تعديل JSON، وتصدير WebM).
- `cli/render.mjs`: مُصدّر Headless Chrome + FFmpeg.
- `SKILL.md` و `STYLE.md`: تعليمات وقواعد الإنتاج للوكيل الذكي.

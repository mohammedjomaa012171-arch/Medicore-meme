# تشغيل MediCore على جهاز Windows في المستشفى (خطوات مجانية)

هذا الدليل يشغّل النظام على جهاز واحد داخل المستشفى، ويعطيه رابط HTTPS عبر Cloudflare Tunnel (مجاني، ولا يحتاج فتح منافذ في الراوتر).

## ما تحتاجه قبل البدء
1. جهاز Windows يبقى مشغولاً دائماً (يُفضل ألا ينام).
2. Node.js الإصدار 22.13 أو أحدث.
3. حساب Cloudflare مجاني، ونطاق (دومين) مضاف إليه. مثال: `medicore.example.org`.
4. صلاحيات مدير على الجهاز.

## الخطوة 1: تثبيت النظام كخدمة
افتح PowerShell كمدير، واذهب إلى مجلد المشروع، ثم شغّل:

```
powershell -ExecutionPolicy Bypass -File scripts\install-windows.ps1
```

افتح المتصفح على `http://localhost:8080` وأنشئ حساب المدير.

## الخطوة 2: إعداد الرابط العام (HTTPS)
في نفس نافذة المدير:

```
powershell -ExecutionPolicy Bypass -File deploy\windows\setup-tunnel.ps1 -Hostname medicore.example.org
```

سيفتح المتصفح لتسجيل الدخول إلى Cloudflare واختيار النطاق. بعدها يصبح النظام متاحاً على `https://medicore.example.org`.

## الخطوة 3: حفظ مفاتيح واتساب والذكاء الاصطناعي (اختياري الآن)
```
powershell -ExecutionPolicy Bypass -File deploy\windows\set-secrets.ps1
```
المفاتيح تُكتب في موجّه مخفي ولا تظهر في الشاشة أو في المستودع. اضغط Enter لتخطي أي قيمة.

## الخطوة 4: التحقق
1. افتح `https://medicore.example.org/api/health` في المتصفح، ويجب أن يظهر `"ok": true`.
2. سجّل الدخول إلى النظام وتأكد من فتح لوحة النظام من القائمة الجانبية.
3. في واتساب: أضف رابط الـ webhook `https://medicore.example.org/api/whatsapp/webhook` في إعدادات Meta، وأدخل رمز التحقق نفسه المحفوظ في الخطوة 3.

## إيقاف أو إزالة
- إيقاف النظام: من جدولة المهام "MediCore CMMS".
- إزالة الخدمة: `powershell -ExecutionPolicy Bypass -File scripts\install-windows.ps1 -Uninstall`.

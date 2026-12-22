# KOI HAVEN — A Living Zen Pond

บ่อปลาคาร์ฟ 3 มิติแบบโต้ตอบได้ สร้างด้วย React, TypeScript, Vite, Three.js และ React Three Fiber
โมเดล ลวดลาย พื้นผิว และเสียงทั้งหมดสร้างด้วยโค้ด ไม่มีไฟล์ภาพ วิดีโอ โมเดล หรือเสียงจากภายนอก (ฟอนต์โหลดจาก Google Fonts ถ้าออฟไลน์จะใช้ฟอนต์ในเครื่องแทน)

## ติดตั้งและเปิดใช้งาน

ต้องมี Node.js 20.19 ขึ้นไป เปิด PowerShell ในโฟลเดอร์นี้แล้วพิมพ์

```powershell
npm install
npm run dev
```

จากนั้นเปิด http://localhost:5173

| คำสั่ง | ผลลัพธ์ |
| --- | --- |
| `npm run dev` | เปิดโหมดพัฒนา แก้โค้ดแล้วเห็นผลทันที |
| `npm run build` | สร้างเว็บสำหรับอัปโหลดขึ้นโฮสต์ ไว้ใน `dist/` |
| `npm run preview` | ลองเปิดเว็บที่ build แล้ว |
| `npm run build:single` | รวมทั้งเว็บเป็นไฟล์ HTML ไฟล์เดียวใน `dist-single/` ดับเบิลคลิกเปิดได้เลย |

## วิธีเล่น

- แตะน้ำ: โปรยอาหาร (เปลี่ยนเป็น "เรียกปลา" ได้ใน ปรับบ่อ)
- กดค้างบนน้ำแล้วลาก: กวนน้ำ ปลาที่อยู่ใกล้จะว่ายหนี
- แตะตัวปลา: ดูข้อมูล และให้กล้องตามปลาตัวนั้น
- ลากเพื่อหมุนกล้อง เลื่อนล้อหรือหุบนิ้วเพื่อซูม คลิกขวาหรือสองนิ้วเพื่อเลื่อน
- คีย์ลัด: `F` ให้อาหาร, `H` ซ่อนหรือแสดงปุ่ม, `Esc` ออกจากโหมด

## โครงสร้าง

```
src/
├── App.tsx, main.tsx
├── store/pondStore.ts        สถานะ ค่าตั้ง LocalStorage และตารางคุณภาพกราฟิก
├── hooks/                    useDayNight, useWeather, useFishAI, useSound
├── engine/                   ส่วนที่ไม่ขึ้นกับ React
│   ├── pipeline.ts           ลำดับการวาด: ฉาก > ภาพสะท้อน > น้ำ > แสงฟุ้งและลำแสง
│   ├── waterSim.ts           จำลองคลื่นบน GPU และลายแสงใต้น้ำ (caustics)
│   ├── koiPatterns.ts        ลวดลายปลา 8 สายพันธุ์
│   ├── pondMaterial.ts       วัสดุกลาง (ลม ความเปียก ลายแสง)
│   ├── materials.ts, bakeTextures.ts
│   ├── daylight.ts           ช่วงเวลาและสภาพอากาศ
│   └── audio.ts              เสียงสังเคราะห์ด้วย Web Audio
├── components/pond/          PondScene, PondBase, WaterSurface, KoiFish, FishAI, Waterfall,
│                             Rocks, Garden, Trees, Plants, Environment, Lighting, Particles,
│                             CameraRig, Interaction, RandomEvents, Food
├── components/ui/            Header, ControlPanel, SettingsPanel, FishInfo, DayWheel, PhotoBar ...
├── utils/                    รูปทรงบ่อ เรขาคณิตปลา หิน ใบไม้ และฟังก์ชันคณิตศาสตร์
└── styles/index.css
```

## เพิ่มปลาและของตกแต่ง

**สายพันธุ์ใหม่** (`src/engine/koiPatterns.ts`)
1. เพิ่มรายการใน `VARIETIES` และชนิด `VarietyId`
2. เพิ่มเงื่อนไข `else if(V==8)` ใน shader โดย `s` คือตำแหน่งจากหัวถึงหาง (0 ถึง 1) และ `a` คือจากหลังถึงท้อง (0 ถึง 1)
3. ใส่หมายเลขสายพันธุ์ลงใน `LINEUP` ที่ `src/components/pond/FishAI.ts`

**จำนวนปลาสูงสุด** แก้ `MAX_FISH` พร้อมเพิ่มชื่อใน `NAMES` และรายการใน `LINEUP` ให้ครบจำนวน

**ใช้โมเดลปลา GLB แทน** โหลดด้วย `useGLTF` แล้วนำ geometry ไปแทน `koiGeometry()` ใน `KoiFish.tsx` โมเดลต้องยาว 1 หน่วย หัวชี้ +X หลังชี้ +Y และมี attribute `aFin` (ถ้าไม่มีให้ใส่ศูนย์ทุกจุด ลำตัวจะยังว่ายได้ แต่ครีบไม่กระพือแยก)

**ของตกแต่ง** เพิ่ม component ใน `components/pond/` แล้ววางใน `World` ของ `PondScene.tsx`
- `groundHeight(x, z)` ให้ความสูงพื้น ส่วน `bankDistance(x, z)` ติดลบเมื่ออยู่ในน้ำ
- ใช้วัสดุจาก `materials()` เพื่อให้รับแสง ลม และความเปียกเหมือนของชิ้นอื่น
- ของที่อยู่ในน้ำให้เพิ่มใน `OBSTACLES` (`utils/pondShape.ts`) ปลาจะว่ายอ้อมเอง

## ข้อจำกัด

- ต้องใช้เบราว์เซอร์ที่รองรับ WebGL 2 และควรเปิดการเร่งฮาร์ดแวร์
- ปลา หิน และต้นไม้เป็นโมเดลที่คำนวณขึ้น ยังไม่ละเอียดเท่าโมเดลสแกนจากของจริง
- เสียงเป็นเสียงสังเคราะห์ ไม่ใช่เสียงบันทึกจากธรรมชาติ
- ภาพสะท้อนคำนวณเฉพาะบนผิวน้ำ และไม่รวมสิ่งที่อยู่ใต้น้ำหรือเอฟเฟกต์โปร่งใส
- ภาพถ่ายมีขนาดเท่ากับพื้นที่แสดงผลคูณความละเอียดของระดับกราฟิก เลือก "สูงสุด" ก่อนถ่ายจะได้ภาพใหญ่ขึ้นบนจอความละเอียดสูง
- เปิดหน้าเว็บโดยเติม `#debug` ต่อท้าย URL จะหยุดเวลาไว้สำหรับทดสอบ (ใช้ `__koi.step()` ใน console)

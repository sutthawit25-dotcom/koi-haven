import { Cloud, CloudDrizzle, CloudFog, CloudRain, Sun, type LucideIcon } from 'lucide-react'
import type { Channel, Quality, TimeMode, Weather } from '../../store/pondStore'

export const TIMES: { id: TimeMode; name: string; note: string }[] = [
  { id: 'sunrise', name: 'พระอาทิตย์ขึ้น', note: 'แสงส้มอ่อนลอดใบไม้' },
  { id: 'morning', name: 'ยามเช้า', note: 'แสงธรรมชาติ น้ำใส' },
  { id: 'noon', name: 'กลางวัน', note: 'แดดส่องถึงก้นบ่อ' },
  { id: 'sunset', name: 'พระอาทิตย์ตก', note: 'แสงสีทองบนผิวน้ำ' },
  { id: 'night', name: 'กลางคืน', note: 'โคมหินส่องสว่าง' },
  { id: 'moon', name: 'แสงจันทร์', note: 'จันทร์สะท้อนในบ่อ' },
]
export const WEATHERS: { id: Weather; name: string; icon: LucideIcon }[] = [
  { id: 'clear', name: 'ฟ้าใส', icon: Sun }, { id: 'cloudy', name: 'มีเมฆ', icon: Cloud }, { id: 'drizzle', name: 'ฝนปรอย', icon: CloudDrizzle },
  { id: 'rain', name: 'ฝนตก', icon: CloudRain }, { id: 'mist', name: 'หมอกเช้า', icon: CloudFog },
]
export const QUALITIES: { id: Quality; name: string }[] = [{ id: 'low', name: 'ต่ำ' }, { id: 'medium', name: 'กลาง' }, { id: 'high', name: 'สูง' }, { id: 'ultra', name: 'สูงสุด' }]
export const CHANNELS: { id: Channel; name: string }[] = [
  { id: 'fall', name: 'น้ำตก' }, { id: 'stream', name: 'น้ำไหลและน้ำกระเพื่อม' }, { id: 'birds', name: 'นกและแมลง' }, { id: 'wind', name: 'ลมและใบไม้' }, { id: 'rain', name: 'ฝน' },
]
export const clockText = (h: number) => { const m = Math.floor(((h + 24) % 24) * 60); return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}` }

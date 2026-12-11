export interface PhotoMetadata {
  id: string
  filename: string
  lat: number
  lon: number
  date: string
  year: number
  month: number
  thumbnail: string
  display: string
  place?: string
  comment?: string
}

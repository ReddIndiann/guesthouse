import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControl,
  InputLabel,
  MenuItem,
  Select,
  TextField,
  useMediaQuery,
  useTheme,
} from '@mui/material'
import type { HotelRoomTier, PropertyCategory, Room, RoomInput, RoomType } from '../../types'
import { ROOM_TYPES } from '../../types'
import { useGuestplace } from '../../context/GuestplaceContext'
import { formatMoney } from '../../utils/currency'
import { compressImageFile } from '../../utils/image'

interface RoomFormDialogProps {
  open: boolean
  onClose: () => void
  onSubmit: (input: RoomInput) => Promise<void>
  initial?: Room | null
  existingNumbers?: string[]
  propertyType?: PropertyCategory
}

const COMMON_AMENITIES = [
  'WiFi',
  'TV',
  'Fridge',
  'Hot Water',
  'Balcony',
  'Desk',
  'Kettle',
  'Wardrobe',
  'Mini-bar',
]

const emptyForm: RoomInput = {
  number: '',
  floor: 1,
  type: 'double',
  hasAirConditioning: true,
  capacity: 2,
  amenities: [],
  rateTier: 'standard',
  rateCategoryId: undefined,
  conditionNotes: '',
  doorCode: '',
  nightlyPrice: undefined,
  imageUrl: '',
}

function parseAmenities(text: string): string[] {
  return text
    .split(',')
    .map((a) => a.trim())
    .filter(Boolean)
}

export function RoomFormDialog({
  open,
  onClose,
  onSubmit,
  initial,
  existingNumbers = [],
  propertyType = 'guesthouse',
}: RoomFormDialogProps) {
  const { settings } = useGuestplace()
  const isAirbnb = propertyType === 'airbnb'
  const isHotelOrResort = propertyType === 'hotel' || propertyType === 'resort'
  const customGuesthouseCategories = (settings.rates.custom ?? []).filter(
    (c) => c.enabled !== false,
  )
  const customHotelTiers = (settings.hotelRates?.custom ?? []).filter(
    (c) => c.enabled !== false,
  )
  const theme = useTheme()
  const fullScreen = useMediaQuery(theme.breakpoints.down('sm'))
  const isEdit = !!initial

  const [form, setForm] = useState<RoomInput>(emptyForm)
  const [floorText, setFloorText] = useState('1')
  const [capacityText, setCapacityText] = useState('2')
  const [customRateText, setCustomRateText] = useState('')
  const [amenitiesText, setAmenitiesText] = useState('')
  const [imageUrl, setImageUrl] = useState('')
  const [uploadingImage, setUploadingImage] = useState(false)
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [savedNotice, setSavedNotice] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    if (initial) {
      setForm({
        number: initial.number,
        floor: initial.floor,
        type: initial.type,
        hasAirConditioning: initial.hasAirConditioning,
        capacity: initial.capacity,
        amenities: initial.amenities,
        rateTier: initial.rateTier ?? (initial.type === 'suite' ? 'suite' : 'standard'),
        rateCategoryId: initial.rateCategoryId,
        conditionNotes: initial.conditionNotes ?? '',
        doorCode: initial.doorCode ?? '',
        nightlyPrice: initial.nightlyPrice,
        imageUrl: initial.imageUrl ?? '',
      })
      setFloorText(String(initial.floor))
      setCapacityText(String(initial.capacity))
      setCustomRateText(initial.nightlyPrice ? String(initial.nightlyPrice) : '')
      setAmenitiesText(initial.amenities.join(', '))
      setImageUrl(initial.imageUrl ?? '')
    } else {
      setForm(emptyForm)
      setFloorText('1')
      setCapacityText('2')
      setCustomRateText('')
      setAmenitiesText('')
      setImageUrl('')
    }
    setSavedNotice(null)
    setError(null)
  }, [open, initial])

  const selectedAmenities = parseAmenities(amenitiesText)
  const selectedAmenitiesLower = new Set(selectedAmenities.map((a) => a.toLowerCase()))

  const handleImageUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setError(null)
    setUploadingImage(true)
    try {
      const compressed = await compressImageFile(file, 900, 900, 0.8)
      setImageUrl(compressed)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to process image')
    } finally {
      setUploadingImage(false)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  const toggleAmenityChip = (amenity: string) => {
    const lower = amenity.toLowerCase()
    const next = selectedAmenitiesLower.has(lower)
      ? selectedAmenities.filter((a) => a.toLowerCase() !== lower)
      : [...selectedAmenities, amenity]
    setAmenitiesText(next.join(', '))
  }

  const handleSubmit = async (keepOpenForNext = false) => {
    setError(null)
    setSavedNotice(null)
    const number = form.number.trim()
    if (!number) {
      setError(isAirbnb ? 'Unit name / number is required' : 'Room number is required')
      return
    }

    const parsedFloor = floorText.trim() === '' ? NaN : Number(floorText)
    if (!Number.isInteger(parsedFloor) || parsedFloor < 0) {
      setError('Floor must be 0 or higher')
      return
    }

    const parsedCapacity = capacityText.trim() === '' ? NaN : Number(capacityText)
    if (!Number.isInteger(parsedCapacity) || parsedCapacity < 1) {
      setError('Capacity must be at least 1')
      return
    }

    const parsedCustomRate =
      customRateText.trim() === '' ? undefined : Number(customRateText)
    if (
      parsedCustomRate !== undefined &&
      (Number.isNaN(parsedCustomRate) || parsedCustomRate <= 0)
    ) {
      setError('Custom rate must be a positive number, or leave blank for branch default')
      return
    }

    const duplicate = existingNumbers.some(
      (n) => n.toLowerCase() === number.toLowerCase() && n !== initial?.number,
    )
    if (duplicate) {
      setError(`${isAirbnb ? 'Unit' : 'Room'} ${number} already exists`)
      return
    }

    const amenities = parseAmenities(amenitiesText)

    setSubmitting(true)
    try {
      await onSubmit({
        ...form,
        number,
        floor: parsedFloor,
        capacity: parsedCapacity,
        amenities,
        rateTier: isHotelOrResort && !form.rateCategoryId ? (form.rateTier ?? 'standard') : undefined,
        rateCategoryId: form.rateCategoryId || undefined,
        conditionNotes: form.conditionNotes?.trim() || undefined,
        nightlyPrice: parsedCustomRate,
        imageUrl: imageUrl.trim() || undefined,
      })

      if (keepOpenForNext && !isEdit) {
        // Keep floor, room type, AC, tier, and amenities so adding sibling rooms on the same floor is fast
        setForm((prev) => ({
          ...prev,
          number: '',
          conditionNotes: '',
          doorCode: '',
          nightlyPrice: undefined,
          imageUrl: '',
        }))
        setCustomRateText('')
        setImageUrl('')
        setSavedNotice(`Added ${isAirbnb ? 'Unit' : 'Room'} ${number}. Ready for the next one.`)
      } else {
        onClose()
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save room')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onClose={onClose} fullScreen={fullScreen} maxWidth="xs" fullWidth>
      <DialogTitle sx={{ fontWeight: 600, pb: 0 }}>
        {isEdit
          ? isAirbnb
            ? `Edit Unit ${initial?.number}`
            : `Edit room ${initial?.number}`
          : isAirbnb
            ? 'Add Unit / Apartment'
            : 'Add room'}
      </DialogTitle>
      <DialogContent className="flex flex-col gap-4 pt-4">
        {savedNotice && (
          <p className="rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs font-medium text-emerald-800">
            ✓ {savedNotice}
          </p>
        )}

        <TextField
          label={isAirbnb ? 'Unit name / number' : 'Room number'}
          value={form.number}
          onChange={(e) => setForm((f) => ({ ...f, number: e.target.value }))}
          placeholder={isAirbnb ? 'e.g. Penthouse 4B or Studio 2' : 'e.g. 101'}
          required
          fullWidth
        />

        <div className="grid grid-cols-2 gap-3">
          <TextField
            label="Floor"
            type="text"
            inputMode="numeric"
            value={floorText}
            onChange={(e) => {
              const cleaned = e.target.value.replace(/[^0-9]/g, '')
              setFloorText(cleaned.replace(/^0+(?=\d)/, ''))
            }}
            required
            fullWidth
          />
          <TextField
            label="Capacity"
            type="text"
            inputMode="numeric"
            value={capacityText}
            onChange={(e) => {
              const cleaned = e.target.value.replace(/[^0-9]/g, '')
              setCapacityText(cleaned.replace(/^0+(?=\d)/, ''))
            }}
            required
            fullWidth
          />
        </div>

        <FormControl fullWidth size="small">
          <InputLabel>Room type</InputLabel>
          <Select
            label="Room type"
            value={form.type}
            onChange={(e) => {
              const nextType = e.target.value as RoomType
              setForm((f) => ({
                ...f,
                type: nextType,
                ...(nextType === 'suite' && isHotelOrResort ? { rateTier: 'suite' } : {}),
              }))
            }}
          >
            {ROOM_TYPES.map((t) => (
              <MenuItem key={t} value={t} className="capitalize">
                {t}
              </MenuItem>
            ))}
          </Select>
        </FormControl>

        {isHotelOrResort && (
          <FormControl fullWidth size="small">
            <InputLabel>Rate tier</InputLabel>
            <Select
              label="Rate tier"
              value={form.rateCategoryId ? `custom:${form.rateCategoryId}` : (form.rateTier ?? 'standard')}
              onChange={(e) => {
                const val = String(e.target.value)
                if (val.startsWith('custom:')) {
                  setForm((f) => ({ ...f, rateCategoryId: val.slice(7), rateTier: undefined }))
                } else {
                  setForm((f) => ({ ...f, rateCategoryId: undefined, rateTier: val as HotelRoomTier }))
                }
              }}
            >
              <MenuItem value="standard">
                {settings.hotelRates?.standard?.name?.trim() ||
                  (propertyType === 'resort' ? 'Standard Chalet / Room' : 'Standard Room')}
              </MenuItem>
              <MenuItem value="deluxe">
                {settings.hotelRates?.deluxe?.name?.trim() ||
                  (propertyType === 'resort' ? 'Deluxe Villa / Oceanfront' : 'Deluxe Room')}
              </MenuItem>
              <MenuItem value="suite">
                {settings.hotelRates?.suite?.name?.trim() ||
                  (propertyType === 'resort'
                    ? 'Executive Suite / Presidential Villa'
                    : 'Executive Suite')}
              </MenuItem>
              {customHotelTiers.map((tier) => (
                <MenuItem key={tier.id} value={`custom:${tier.id}`}>
                  {tier.name} ({formatMoney(tier.nightlyRate)}/night)
                </MenuItem>
              ))}
            </Select>
          </FormControl>
        )}

        {!isAirbnb && !isHotelOrResort && customGuesthouseCategories.length > 0 && (
          <FormControl fullWidth size="small">
            <InputLabel>Pricing category</InputLabel>
            <Select
              label="Pricing category"
              value={form.rateCategoryId ?? ''}
              onChange={(e) =>
                setForm((f) => ({ ...f, rateCategoryId: String(e.target.value) || undefined }))
              }
            >
              <MenuItem value="">Default (based on AC / Suite)</MenuItem>
              {customGuesthouseCategories.map((cat) => (
                <MenuItem key={cat.id} value={cat.id}>
                  {cat.name} ({formatMoney(cat.fullDay)}/day)
                </MenuItem>
              ))}
            </Select>
          </FormControl>
        )}

        <FormControl fullWidth size="small">
          <InputLabel>Air conditioning</InputLabel>
          <Select
            label="Air conditioning"
            value={form.hasAirConditioning ? 'yes' : 'no'}
            onChange={(e) =>
              setForm((f) => ({ ...f, hasAirConditioning: e.target.value === 'yes' }))
            }
          >
            <MenuItem value="yes">Air conditioned (AC)</MenuItem>
            <MenuItem value="no">Non air conditioned (Fan)</MenuItem>
          </Select>
        </FormControl>

        <TextField
          label={
            propertyType === 'guesthouse'
              ? 'Custom Full-Day Rate (₵) — Optional'
              : 'Custom Nightly Rate (₵) — Optional'
          }
          type="number"
          value={customRateText}
          onChange={(e) => setCustomRateText(e.target.value)}
          placeholder="Leave empty to use branch default"
          helperText="Override the default rate if this specific room has unique pricing"
          slotProps={{ htmlInput: { min: 1 } }}
          fullWidth
          size="small"
        />

        {isAirbnb && (
          <TextField
            label="Unit Door PIN / Keybox Code"
            value={form.doorCode ?? ''}
            onChange={(e) => setForm((f) => ({ ...f, doorCode: e.target.value }))}
            placeholder="e.g. 4829# or Lockbox 1234"
            fullWidth
            size="small"
            helperText="Included on guest folio & receipt for keyless check-in"
          />
        )}

        <TextField
          label="Condition / Front-desk notes (Optional)"
          value={form.conditionNotes ?? ''}
          onChange={(e) => setForm((f) => ({ ...f, conditionNotes: e.target.value }))}
          placeholder="e.g. Balcony · Pool view, or Smaller room · Fan backup"
          helperText="Helps staff tell rooms apart on the same floor"
          fullWidth
          size="small"
        />

        {/* Room / Unit Photo (shown on Public Stay Page) */}
        <div className="rounded-xl border border-[var(--color-line)] bg-[var(--color-cream)]/50 p-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-[var(--color-ink)]">
              {isAirbnb ? 'Unit Photo (Optional)' : 'Room Photo (Optional)'}
            </span>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleImageUpload}
              className="hidden"
            />
            <button
              type="button"
              disabled={uploadingImage}
              onClick={() => fileInputRef.current?.click()}
              className="rounded-lg border border-[var(--color-line)] bg-white px-2.5 py-1 text-xs font-medium text-[var(--color-ink)] hover:bg-[var(--color-cream)]"
            >
              {uploadingImage ? 'Processing…' : imageUrl ? 'Change photo' : 'Upload photo'}
            </button>
          </div>
          {imageUrl && (
            <div className="flex items-center gap-2.5">
              <img
                src={imageUrl}
                alt="Room preview"
                className="h-12 w-16 rounded-lg object-cover border border-[var(--color-line)]"
              />
              <button
                type="button"
                onClick={() => setImageUrl('')}
                className="text-xs text-rose-600 hover:underline"
              >
                Remove photo
              </button>
            </div>
          )}
        </div>

        <div className="space-y-2">
          <div className="flex flex-wrap gap-1.5">
            {COMMON_AMENITIES.map((amenity) => {
              const active = selectedAmenitiesLower.has(amenity.toLowerCase())
              return (
                <button
                  key={amenity}
                  type="button"
                  onClick={() => toggleAmenityChip(amenity)}
                  className={`rounded-full border px-2.5 py-1 text-xs font-medium transition ${
                    active
                      ? 'border-[var(--color-accent)] bg-[var(--color-accent)]/10 text-[var(--color-accent)]'
                      : 'border-[var(--color-line)] bg-white text-[var(--color-muted)] hover:border-[var(--color-ink)]/40'
                  }`}
                >
                  {active ? '✓ ' : '+ '}
                  {amenity}
                </button>
              )
            })}
          </div>
          <TextField
            label="Amenities"
            value={amenitiesText}
            onChange={(e) => setAmenitiesText(e.target.value)}
            placeholder="WiFi, TV, Fridge"
            helperText="Tap chips above or type extra amenities separated by commas"
            fullWidth
            size="small"
          />
        </div>

        {error && (
          <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>
        )}
      </DialogContent>
      <DialogActions
        sx={{
          px: { xs: 2, sm: 3 },
          pb: { xs: 2, sm: 3 },
          flexDirection: { xs: 'column-reverse', sm: 'row' },
          gap: 1,
          '& > button': { width: { xs: '100%', sm: 'auto' }, m: '0 !important' },
        }}
      >
        <Button onClick={onClose} color="inherit" size="large">
          Cancel
        </Button>
        {!isEdit && (
          <Button
            variant="outlined"
            onClick={() => handleSubmit(true)}
            disabled={submitting}
            size="large"
          >
            Save & Add Another
          </Button>
        )}
        <Button variant="contained" onClick={() => handleSubmit(false)} disabled={submitting} size="large">
          {submitting ? 'Saving…' : isEdit ? 'Save changes' : isAirbnb ? 'Add unit' : 'Add room'}
        </Button>
      </DialogActions>
    </Dialog>
  )
}

# Catrin Men's Barbershop

Bilingual (ES / EN) web application for **Catrin Men's Barbershop** in Puerto Peñasco, Sonora, México (`Av. Coahuila 444, Benito Juárez, 83554 Puerto Peñasco, Son.`).

## Features
- **Phone Session Access**: Sign in with a phone number (plus optional display name) to link appointments, check-in QR passes, and referral codes.
- **Home & Services Showcase**: Classic Haircut ($25), Haircut + Beard ($40), Beard Trim ($20), and Kids Haircut ($20), loyalty/referral summary, official Instagram QR card, Quick Access status widget, and client reviews.
- **5-Step Online Booking**: Real-time barber chair availability (Mon–Sat, 9:15 AM–8:00 PM), date picker with Sunday validation, notes, referral/points discounts (-$5), and instant QR check-in pass modal.
- **Appointments & Passes**: Pending and cancelled bookings, expandable QR passes, Instagram summary copy, cancellation (releasing slots), REST API sync & JSON export (`bookings.json`), and local Daniel AI history.
- **Studio & Contact**: 6 barbers with specialties & expandable schedules, photo gallery with zoom lightbox, client reviews, GPS location helper, Google Maps directions, and 3-hour cancellation policy.
- **Daniel AI Concierge**: Server-side `@google/genai` streaming chat (`gemini-3.1-flash-lite` / `gemini-4-hydrogen`), optional Google Maps grounding, voice-note recording/upload transcription (`gemini-3.5-transcribe`), and Voice Studio TTS playback (`gemini-3.8-flash-lite-tts`).

## Development
```bash
npm install
npm run dev
```

Runs the Express + Vite server on `http://0.0.0.0:3000`.

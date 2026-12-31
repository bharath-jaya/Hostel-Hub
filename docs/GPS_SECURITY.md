# GPS attendance: safeguards and limits

The server checks distance from the configured hostel coordinates within the existing radius, the 8 PM to 10 PM window and one record per day. It also rejects readings with missing details, accuracy worse than 60 m (`GPS_MAX_ACCURACY_M`), a timestamp more than 2 minutes off, or a jump of over 1 km at more than 150 km/h.

Only readings that end in saved attendance are remembered for the jump check. Rejections are written to the server log. There is no Warden review screen. Jump history is held in memory, so it resets on restart, and only helps when there is earlier saved attendance.

## Limits
This does not stop fake GPS. A mock-location app or a modified request can send believable coordinates, accuracy and time. The Android app uses the WebView's location, with no mock-location detection.

## Future work
Native Android mock-location check, Play Integrity device attestation, and a second proof of presence such as a rotating QR code at the hostel or warden spot checks.

## Interview answer
"The server does not trust the phone's distance calculation. It checks the coordinates, accuracy, reading time, time window, duplicates and impossible jumps. These stop casual misuse, but GPS alone cannot prove presence, and a good spoofing app can still pass. I would add native mock-location detection, device attestation and an on-site rotating QR code."

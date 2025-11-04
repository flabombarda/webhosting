const express = require('express');
const ICAL = require('ical.js');

const app = express();
const PORT = 3000;

// Your actual iCal URLs
const bookingCalendarUrl = 'https://ical.booking.com/v1/export?t=f6f6dec0-2860-4d63-9914-052a066f61ea';
const airbnbCalendarUrl = 'https://www.airbnb.com/calendar/ical/1529829270948438898.ics?s=aa26e2d3347244932453ef9255e094c3';
const bookingCalendarUrl2 = 'https://ical.booking.com/v1/export?t=57b4ce92-c052-46c4-b920-a24d3d070af8';
const airbnbCalendarUrl2 = 'https://www.airbnb.com/calendar/ical/968607174982006859.ics?s=4bef98b34265c6ec0f38caf543226237';

async function fetchICal(url) {
    try {
        const response = await fetch(url);
        if (!response.ok) {
            throw new Error(`HTTP error! Status: ${response.status}`);
        }
        const icalData = await response.text();
        console.log('Fetched data from', url, ':', icalData.substring(0, 200));
        try {
            const jcalData = ICAL.parse(icalData);
            const comp = new ICAL.Component(jcalData);
            return comp;
        } catch (err) {
            console.error('Error parsing iCal data from', url, ':', err);
            throw err;
        }
    } catch (error) {
        console.error('Error fetching iCal data:', error);
        return null; // Return null or a default value in case of error
    }
}

// Serve static files from /static
app.use('/static', express.static('public'));

app.get('/', async (req, res) => {
    try {
        const [bookingCal, airbnbCal, bookingCal2, airbnbCal2] = await Promise.all([
            fetchICal(bookingCalendarUrl),
            fetchICal(airbnbCalendarUrl),
            fetchICal(bookingCalendarUrl2),
            fetchICal(airbnbCalendarUrl2),
        ]);

        const events1 = [];
        const events2 = [];

        // Helper function to process events with source label and push to respective events array
        function processEvents(cal, source, eventsArray) {
            if (!cal) return; // Skip processing if cal is null
            cal.getAllSubcomponents('vevent').forEach(vevent => {
                const event = new ICAL.Event(vevent);
                eventsArray.push({
                    checkIn: event.startDate.toJSDate(),
                    checkOut: event.endDate.toJSDate(),
                    source: source,
                    summary: event.summary,
                    description: event.description,
                    location: event.location,
                    uid: event.uid,
                    organizer: event.organizer ? event.organizer.toString() : null, //Convert to string
                    status: event.status
                });
            });
        }

        // Process calendars for listing 1
        processEvents(bookingCal, 'Booking', events1);
        processEvents(airbnbCal, 'Airbnb', events1);

        // Process calendars for listing 2
        processEvents(bookingCal2, 'Booking', events2);
        processEvents(airbnbCal2, 'Airbnb', events2);

        // Filter upcoming reservations
        const now = new Date();
        const oneDayBefore = new Date(now);
        oneDayBefore.setDate(now.getDate() - 1);

        const upcomingReservations1 = events1
            .filter(e => e.checkIn >= oneDayBefore)
            .sort((a, b) => a.checkIn - b.checkIn);

        const upcomingReservations2 = events2
            .filter(e => e.checkIn >= oneDayBefore)
            .sort((a, b) => a.checkIn - b.checkIn);

        // Function to format date as DD/MM/YYYY
        function formatDate(date) {
            const day = String(date.getDate()).padStart(2, '0');
            const month = String(date.getMonth() + 1).padStart(2, '0'); // Month is 0-indexed
            const year = date.getFullYear();
            return `${day}/${month}/${year}`;
        }

        // Function to generate HTML table rows
        function generateTableRows(reservations) {
            const now = new Date();
            const threeDaysFromNow = new Date(now);
            threeDaysFromNow.setDate(now.getDate() + 3);

            let rows = '';
            reservations.forEach(r => {
                const isWithinThreeDays = r.checkIn <= threeDaysFromNow;
                const rowClass = isWithinThreeDays ? 'highlighted-reservation' : '';

                rows += `
                    <tr class="${rowClass}">
                        <td>${r.source}</td>
                        <td>${formatDate(r.checkIn)}</td>
                        <td>${formatDate(r.checkOut)}</td>
                        <td>${r.description}</td>
                    </tr>
                `;
            });
            return rows;
        }

        // Generate HTML output
        const html = `
            <!DOCTYPE html>
            <html lang="en">
            <head>
                <meta charset="UTF-8">
                <meta name="viewport" content="width=device-width, initial-scale=1.0">
                <title>Upcoming Reservations</title>
                <link rel="stylesheet" href="/static/css/style.css">
            </head>
            <body>
                <div class="container">
                    <h1>Upcoming Reservations</h1>
                    <div class="listing">
                        <h2>Studio Artur Prado</h2>
                        <table>
                            <thead>
                                <tr>
                                    <th>Source</th>
                                    <th>Check-In</th>
                                    <th>Check-Out</th>
                                    <th>Description</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${generateTableRows(upcomingReservations1)}
                            </tbody>
                        </table>
                    </div>
                    <div class="listing">
                        <h2>Studio Augusta</h2>
                        <table>
                            <thead>
                                <tr>
                                    <th>Source</th>
                                    <th>Check-In</th>
                                    <th>Check-Out</th>
                                    <th>Description</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${generateTableRows(upcomingReservations2)}
                            </tbody>
                        </table>
                    </div>
                </div>
            </body>
            </html>
        `;

        res.send(html);
    } catch (err) {
        console.error('Error fetching or parsing calendars:', err);
        res.status(500).send('Error fetching or parsing calendars. Check logs for details.');
    }
});

app.listen(PORT, () => {
    console.log(`Server running at http://localhost:${PORT}`);
});

//
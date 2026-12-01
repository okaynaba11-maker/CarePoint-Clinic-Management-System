# CarePoint Clinic Management System — Presentation Outline

## 1. Introduction and purpose
CarePoint is a web-based clinic management system that connects clinic staff, doctors, and patients through one role-based platform. It organizes patient information, doctor schedules, appointment requests, appointment confirmations, and consultation records.

## 2. Three user roles

### Receptionist / Admin
- Manages patient records.
- Publishes and maintains doctors' weekly working schedules.
- Reviews patient appointment requests.
- Confirms, cancels, or reschedules eligible appointments.
- Retrieves clinic appointment and consultation records.

### Doctor
- Views appointments assigned to their own doctor account.
- Starts a visit after the appointment has been confirmed by the clinic.
- Records diagnosis / assessment, clinical notes, and prescription / recommendations.
- Saves consultation records, which changes the appointment status to Completed.

### Patient / User
- Creates an account and patient profile through registration.
- Browses doctors, specializations, contact information, and weekly clinic hours.
- Selects a doctor and date to view available 30-minute time slots.
- Requests an appointment and provides a reason for the visit.
- Views own booking status and may reschedule or cancel eligible Pending / Confirmed appointments.
- Updates own profile and views own consultation summaries.

## 3. System flowchart / blueprint
Present `clinic-system-flowchart.png` and explain:
1. New patient registration or existing account login.
2. Credential validation and role identification.
3. Patient doctor selection and availability decision.
4. Patient booking is saved as Pending.
5. Admin reviews and confirms or cancels the request.
6. Doctor sees only assigned confirmed appointments.
7. Doctor records consultation and the system marks the appointment Completed.
8. Data communication between React, Axios, Express API, and SQLite database.

## 4. Main system demonstration

### Patient demonstration
1. Register a new patient (or use the demo patient account).
2. Log in to the patient portal.
3. Open Find a doctor and compare available specializations.
4. Choose a doctor and date; show the 30-minute available slots.
5. Submit a request and show that the status is Pending.
6. Open My appointments and demonstrate rescheduling or cancellation (use a separate demo booking).

### Admin demonstration
1. Log in as Receptionist / Admin.
2. Open the appointment list and locate the pending patient request.
3. Confirm the appointment.
4. Show patient record management and doctor schedule management.

### Doctor demonstration
1. Log in as the doctor assigned to the confirmed booking.
2. Show the assigned appointment.
3. Start the confirmed visit.
4. Record a consultation and save it.
5. Show the Completed appointment status.

### Patient follow-up
Log in as the patient again and show the updated appointment status and consultation summary under Medical history.

## 5. Required React technologies

| Technology | Where it is used |
|---|---|
| React Hooks | Local component state, form input, loading / error feedback, and dynamic available slots |
| React Router DOM | Navigation between login, registration, role dashboards, patients, appointments, doctors, schedules, profile, and consultation pages |
| Zustand | Shared and persistent authenticated user / role / token state |
| Axios | Sends frontend HTTP requests to backend API endpoints and attaches JWT for protected requests |
| Tailwind CSS | Responsive layout, navigation, cards, forms, tables, and role-specific interfaces |

## 6. Backend and database communication
- Express API authenticates users using JWT and checks permissions by role.
- Validation checks required fields, schedules, date/time, patient ownership, and duplicate appointment slots.
- SQLite stores Users, Patients, Doctors, Schedules, Appointments, and Consultations.
- API responses refresh the React interface after successful operations.

## 7. Presentation reminder
Each member should explain their assigned part and understand how all three roles connect. Use fictional sample accounts and patient data only. This is an academic prototype, not a certified medical-record system.

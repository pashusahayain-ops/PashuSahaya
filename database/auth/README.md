# PashuSahay • Separated Auth & Login Database Tables

This folder contains the separated SQL tables for each user role in the **PashuSahay Login & Registration Modal**:

| Role Tab in Login | Table File | Table Name | Target Portal | Default Demo Account |
| :--- | :--- | :--- | :--- | :--- |
| **Citizen** | [`01_citizen.sql`](01_citizen.sql) | `Citizen` | `#citizen` | `citizen1` / `citizen123` |
| **Rescue Org** | [`02_rescue_org.sql`](02_rescue_org.sql) | `RescueOrg` | `#ngo` | `ngo1` / `ngo123` |
| **BVSc Vet** | [`03_bvsc_vet.sql`](03_bvsc_vet.sql) | `BVScVet` | `#veterinary` | `vet1` / `vet123` |
| **Gov** | [`04_government.sql`](04_government.sql) | `Government` | `#government` | `admin` / `admin123` |
| **Email OTP** | [`05_email_otp.sql`](05_email_otp.sql) | `EmailOtpVerification` | Registration OTP verification | Dynamic 6-digit OTP |

---

## Files Overview

1. **`schema.sql`**  
   Master schema file that creates all 5 tables in order and inserts the 4 default seed demo accounts matching the frontend login modal.

2. **`01_citizen.sql`**  
   Citizen user records including full name, email, username, password, phone, verification status, and timestamps (`ENGINE=InnoDB`).

3. **`02_rescue_org.sql`**  
   Rescue Squad / NGO organizations with organization name, contact person, registration number, operating district, fleet count, and shelter capacity.

4. **`03_bvsc_vet.sql`**  
   Accredited veterinary clinicians with VCI registration number, polyclinic affiliation, and medical specialization.

5. **`04_government.sql`**  
   Department of Animal Resources Development cadre officers with IAS designation, cadre node, and DSC security serial.

6. **`05_email_otp.sql`**  
   Temporary one-time passcode records with expiration timestamps and verification attempt tracking.

---

## How to Import / Run

### MySQL / MariaDB:
```bash
mysql -u root -p pashusahay < database/auth/schema.sql
```

Or run individual role tables:
```bash
mysql -u root -p pashusahay < database/auth/01_citizen.sql
mysql -u root -p pashusahay < database/auth/02_rescue_org.sql
mysql -u root -p pashusahay < database/auth/03_bvsc_vet.sql
mysql -u root -p pashusahay < database/auth/04_government.sql
mysql -u root -p pashusahay < database/auth/05_email_otp.sql
```

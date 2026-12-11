# Project SARLink
<p align="center">
  <img src="images/PROJECT SARLINK - Digitizing Search and Rescue.jpg">
</p>
SARLINK is a real-time Search and Rescue (SAR) operations and incident management web platform built for El Dorado County Search & Rescue (EDSAR). Its purpose is to replace fragmented spreadsheets, paper sign-in boards, and manual radio tallies with a single, centralized system for launching emergency callouts, checking in responding volunteers, tracking field resources, and deploying search teams. By giving Incident Commanders, Incident Support Teams (IST), and rescue volunteers one shared source of truth, SARLINK improves personnel accountability, speeds up resource coordination, and helps teams get into the field faster.

## Description

During a Search and Rescue emergency, the opening minutes of a callout require rapid coordination between command staff and incoming responders. SARLINK addresses this end-to-end operational lifecycle as a containerized full-stack web application built with PostgreSQL, Express, React, Node.js, Socket.IO, and Google OAuth 2.0 role-based authentication. Authorized coordinators initiate missions through the Switchboard, recording validated case numbers, locations, map links, primary and backup radio frequencies, mutual-aid county designations, and called specialty teams, while the Incident Hub provides a searchable command view of active and past incidents with quick-view inspection and data export. 

<p align="center">
  <img src="images/incidenthub.png">
</p>

Responding personnel use a guided three-step Volunteer Check-In workflow that automatically attaches their authenticated name and SAR badge number, captures arrival ETAs and optional hard check-out times, records team preferences, and inventories specialized resources such as equipment, 4×4/ATV vehicles, and K9 units—backed by server-side rules that prevent simultaneous check-ins across multiple active incidents and lock submitted records for integrity. 

<p align="center">
  <img src="images/checkin.png">
</p>

As volunteers check in, their status and reported resources feed into the Tactical Team Dashboard, an interactive drag-and-drop operations board synchronized in real time via Socket.IO that allows Incident Commanders and IST members to monitor incoming responders, organize operating teams, and deploy or reassign personnel between staging, the Command Post, and active field teams.

<p align="center">
  <img src="images/dashboard.png">
</p>

## Timeline

### 26 Jan - 7 Feb
* Add sheriff account capabilities

### 7 Feb - 21 Feb
* Admin page and account functionality added.

### 21 Feb - 7 Mar
* Admin page and account functionality added.

### 7 Mar - 22 Mar
* Admin page and account functionality added.


## Deployment

To deploy this project run
pre requisites : Docker, google-workspace oauth secrets
```bash
  docker build
  docker compose up
```


## Documentation

[Documentation]


## Running Tests

To run tests, run the following command

```bash
  npm run test 
```
example tests are currently run on the github side during merges to main

## Authors

Pierce O’Keefe  
Solomon Arrington  
Daniil Esir  
Ivan Gonzalez  
Valentino Ochoa  
Madison Her  


## License

This project is licensed under the [Apache License 2.0](LICENSE).

You may use, modify, and distribute this software, including for commercial purposes, as long as you:

- include a copy of the license with any distribution
- keep existing copyright, patent, trademark, and attribution notices
- state any significant changes you made to the files

The software is provided "as is", without warranties or conditions of any kind. See the [LICENSE](LICENSE) file for the full terms.

### Third-party software

SARLINK depends on open-source packages (such as React, Express, Vite, Socket.IO, and node-postgres) that are distributed under their own licenses. See each package's license in `node_modules` or on its npm page.


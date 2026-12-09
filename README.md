# Duellbox Checkliste

App für die Schicht in der Duellbox Nürnberg: Checklisten fürs **Aufsperren** und **Zusperren**, Schicht-Erinnerungen, Standort-Erinnerung beim Ankommen und Gehen und ein Schnellzugriff auf Clocki.

## Installieren

Immer die neueste Version: **[Releases › Latest](../../releases/latest)**

- **Android:** [Duellbox.apk](../../releases/latest/download/Duellbox.apk) öffnen und installieren (einmalig „unbekannte Quellen“ erlauben).
- **iPhone:** [Duellbox.ipa](../../releases/latest/download/Duellbox.ipa) laden und in **SideStore** mit „+“ installieren.

## Erste Schritte

1. **Einstellungen › Arbeitsort:** „Adresse suchen“ (Duellbox ist vorausgefüllt) oder vor Ort „Ich bin hier“.
2. **Standort-Erinnerung** einschalten und Standortzugriff auf **„Immer“** stellen.
3. **Aufsperren / Zusperren** öffnen, „Bearbeiten“ und Punkte eintragen.
4. Liste mit **Teilen** an Kollegen schicken. Die fügen die Nachricht unter **Einstellungen › Liste importieren** ein.
5. **Schichten** auf der Startseite eintragen, dann kommt vor Beginn und vor Ende eine Erinnerung.

## Technik

Expo / React Native. Jeder Push auf `main` baut über GitHub Actions eine APK und eine unsignierte IPA und veröffentlicht beide als Release.

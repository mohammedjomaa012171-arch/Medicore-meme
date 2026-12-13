# MediCore Arabic and English support

## Implemented in this phase

- A language switch is available on the sign-in screens and in the application header.
- The choice is stored in the current browser profile using the key `medicore.ui.language`.
- Arabic sets the document language to `ar` and switches the application to right-to-left layout.
- English restores left-to-right layout.
- The client element builder applies an initial Arabic dictionary to common navigation, authentication, equipment, maintenance, work-order and dashboard labels.
- The technician “My Work” view includes initial Arabic labels.

## Current limitations

This is the first bilingual increment, not a completed translation of every screen.

- Text that is not in the translation dictionary remains in English.
- The public service-request portal now shares the browser language preference and translates its main request, status, and feedback flows into Arabic.
- Some server-generated validation errors, report content and organization-provided department/facility names remain in their original language.
- Portal submission dates use the browser's selected language; date, number and currency formatting elsewhere has not yet been standardized.
- Mixed Arabic and English model numbers, serial numbers and asset tags need dedicated cross-browser verification.

## Portal behavior

The public service-request portal reads the same `medicore.ui.language` browser preference as the staff application. Its language button can switch English and Arabic without changing the request number, access token, department records or submitted data. Arabic uses right-to-left layout. User-entered department/facility names and server-provided validation errors remain unchanged.

## Language switch draft preservation\n\nWhen switching languages on the new-request form, current field values are held temporarily in session storage for the page reload and restored immediately. The draft is removed after restoration and is not sent to the server until the requester submits the form.\n\n## Next language work

1. Inventory untranslated strings in high-frequency workflows.
2. Translate asset lookup, work-order execution, guided tests and PM completion.
3. Translate remaining server-generated validation messages and report content used by requesters.
4. Verify RTL tables, menus, dialogs, charts, mixed identifiers and print layouts on phones and desktop.
5. Add automated checks for language switching and key translation coverage where practical.

English remains the default language. The application does not modify stored equipment identifiers or database values when the user changes the interface language.

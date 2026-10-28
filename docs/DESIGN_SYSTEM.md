# WrenchWise portal visual system

## Purpose

The portal uses a framed-sheet operations interface in both themes. This is a visual-only system: routes, permissions, workflow actions, payment rules, learner records, and integrations are unchanged.

## Design rules

- Use a neutral architectural frame around clear white/charcoal work surfaces; never use gradients, glass effects, neon glows, or decorative background grids.
- Ink is reserved for the primary action. Blue communicates information, amber needs attention, and red communicates risk or destructive actions. Brand colour is not used as application chrome.
- Keep reading hierarchy compact: page title, one-line context, then the work area. Tables, filters, and status labels are the primary patterns for operational work.
- Use one consistent 7–12px radius range and restrained borders/shadows so dense screens remain scannable.
- On narrow displays, navigation becomes a normal top section and work content remains full-width.

## Component contract

- `card`, `workspaceSection`, queue panels, and analytics panels use the same flat surface and border treatment.
- Inputs use a plain high-contrast surface and a visible teal focus ring.
- Primary buttons use ink. Secondary buttons are outlined. Drawer scrims are overlays, never buttons.
- Review drawers fit within the viewport and their form area scrolls independently from the fixed heading and actions.

## Verification scope

Verify the light and dark theme on Dashboard, Operations queue, learner ticket, Analytics, and Data Import. Confirm that opening a historic learner review drawer leaves a neutral dimmed backdrop and that all existing actions still work.

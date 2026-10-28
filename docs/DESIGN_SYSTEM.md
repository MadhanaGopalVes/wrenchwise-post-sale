# WrenchWise portal visual system

## Scope

This document defines the visual-only CRM/helpdesk refresh. It does not change learner records, workflows, permissions, financial ledger behavior, or integrations.

## Interface rules

- Both themes use the same information hierarchy: a neutral application canvas, a persistent module rail, clear work surfaces, and one primary action color.
- Body copy is 15px. Supporting copy is never smaller than 12px, and must remain readable in either theme.
- A panel is separated by a quiet tone step and border. There are no gradients, glass effects, glows, or mixed light/dark panels.
- Blue is the action and information color. Green, amber, and red are reserved for success, attention, and risk states.
- Operational work uses tables, structured record sections, contextual tabs, and concise status indicators instead of decorative cards.
- Drawers are fixed to the viewport. Their heading and actions remain visible while the form area scrolls.

## Page vocabulary

- **Operations Home** replaces Dashboard.
- **Learner queue**, **Learner inbox**, **Attention centre**, **Performance**, **Delivery calendar**, **Learning access**, **Team & roles**, **Historic records**, and **Connections** use human work terms.
- Learner records use **Learner brief**, **Messages**, **Delivery**, **Collections**, and **Learning** tabs.

## Verification standard

Visual QA must cover light and dark mode on Operations Home, Learner queue, one learner record, Performance, and Historic records. Check viewport fitting, text contrast, focused controls, and the historic-review drawer before release.

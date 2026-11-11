# Sales and Operations Pilot Rollout

## Purpose and scope

This guide supports the first Wrench Wise Post-Sale Portal pilot for ten Sales
members and five Operations Associates. It covers the approved post-sale flow:

`Sales handover → Onboarding queue → Permanent learner ticket → Delivery and learning access → Learner communication → Collections`

The Journey Playground is excluded from this pilot. Its sidebar entry is
available only to Administrators while the separate, read-only training route
and its assets remain under recovery.

## Administrator go/no-go checklist

Complete these checks before inviting the team. Do not share credentials,
payment secrets, learner exports, or test payment details in training material.

1. Confirm the production release workflow for the intended `main` commit is
   green, including verification, dependency audit, Neon migration when one is
   present, and Vercel deployment.
2. Sign in as an Administrator and review **Connections / Integration health**.
   Resolve every action-required item that is needed by the pilot.
3. Confirm the invited people are active and have the intended roles:
   Sales Associate or Sales Manager; Operations Associate or Operations Manager.
4. Confirm each Operations person who will send learner email has connected
   their own company Zoho mailbox. A sender must never use another employee's
   mailbox.
5. Confirm at least one active, programme-compatible batch and its published
   TrainerCentral course mapping for every programme included in the pilot.
6. Confirm the Razorpay API key, webhook secret, production webhook URL, and
   Neon database migration are configured by checking Integration health. Start
   with a controlled payment-link scenario; a browser redirect is not payment
   proof.
7. Use only approved pilot learner records. Do not use production learner data
   for demonstrations unless it is required and access is role appropriate.

If a required integration is not ready, keep that operation manual for the
pilot or exclude that workflow. Do not give staff an action that will fail.

## Sales walkthrough: 15 minutes

1. Sign in and open **New enrolment**.
2. Enter the confirmed post-sale learner facts, programme, agreement, initial
   payment, payment commitment, and handover context.
3. Review the structured handover before submitting. A sale creates a record
   for Operations; it does not create a generic lead or marketing contact.
4. Explain that corrections and questions are recorded through the learner
   ticket activity, rather than silently changing the submitted sale.
5. Open **Learner queue** to show the high-level progress available to Sales.

## Operations Associate walkthrough: 20 minutes

1. Open **My Operations work** and begin with the assigned live learner.
2. In **Onboarding queue**, record the call outcome, actual call date and time,
   follow-up date when needed, and call notes.
3. For a completed handover, save all four confirmations. The system creates
   the permanent learner ticket only after the saved completed call and all
   required confirmations are present.
4. In the learner ticket, use the current stage and next action first. Keep
   internal comments and work items factual and learner-specific.
5. Assign an appropriate active batch, then complete TrainerCentral access only
   through the documented ticket action.
6. Send learner email only from the Associate's connected company mailbox and
   only for an assigned ticket.

## Operations Manager walkthrough: 20 minutes

1. Open **Learner queue** and use the live and monitoring views to identify
   unassigned, waiting, delivery, learning-access, and collection exceptions.
2. Allocate unassigned work and use the attention centre for priority signals.
3. Review batch and TrainerCentral mapping before asking an Associate to grant
   learning access.
4. For historic records, use the controlled release run. It creates permanent,
   unassigned learner tickets in resumable batches and never sends learners back
   to the onboarding queue.
5. Review reporting as an operational projection, not a replacement accounting
   system.

## Collections and Razorpay walkthrough: 10 minutes

1. Open a learner's **Collections** tab and identify the current contractual
   EMI. Agreed EMI amounts are fixed; actual receipts and differences are shown
   separately.
2. Record a manual receipt only when it is confirmed. Ledger history is
   append-only; do not edit or delete a historic receipt to correct it.
3. An authorized Operations user may create a Razorpay Payment Link for the
   named active EMI. A different requested amount requires a recorded reason
   and must remain within the learner's contractual pending balance.
4. The learner's payment is recorded only after the signed Razorpay webhook is
   received. Do not treat a payment-page redirect, screenshot, or learner claim
   as payment proof.
5. Pay After Placement and Dropped Off historic learners have special rules;
   follow the learner record and the documented business rules rather than
   fabricating an EMI schedule.

## Support boundaries

- Sales reports a missing, incorrect, or duplicate handover to the Operations
  Manager; it is corrected through the audit-preserving portal flow.
- Operations Associates escalate missing batch mapping, LMS failure, ownership,
  or access problems to the Operations Manager.
- The Administrator owns team access, Integration health, provider connection,
  and production release decisions.
- Treat learner information and payment references as confidential. Do not
  paste them into chat, personal email, external spreadsheets, or support
  tickets.

## Pilot acceptance

The pilot is ready to expand only after each role can complete its documented
path, the required integrations show ready for the pilot's scope, and any
exception has a named owner and recovery action.

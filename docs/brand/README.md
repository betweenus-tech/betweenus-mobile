# BetweenUs brandbook

![BetweenUs cream links on green](../../assets/brand/favicon.png)

**Make it easy to see who owes whom.** On a phone, the person, direction and amount should be readable before the user opens a detail page. Use glass to distinguish controls from the information beneath them. Keep the numbers on a steady background.

## Start here

| When you are working on…                                          | Read                                                   |
| ----------------------------------------------------------------- | ------------------------------------------------------ |
| Logo, app icon, splash screen or product language                 | [Identity and voice](#identity-and-voice)              |
| Light and dark colors, amounts, type, spacing or corners          | [Visual foundations](foundations.md)                   |
| Buttons, iconography, lists, forms and feedback                   | [Controls and states](controls.md)                     |
| Tabs, motion, screens, sheets, gestures or accessibility settings | [Liquid Glass and navigation](glass-and-navigation.md) |
| A change ready for review                                         | [UI review checklist](#ui-review-checklist)            |

These are the defaults for new work and changes to existing screens. Follow the linked shared components for implementation. If a design decision changes, update the component, its examples and the relevant page here together. Record any deliberate exception and its reason in the change description.

## Identity and voice

Write **BetweenUs** as one word with a capital B and U. The mark is two rounded cream links with open, overlapping ends. Keep the original paths, orientation, negative space and colors in both themes. Use the artwork as supplied. Avoid letter substitutions, currency symbols, effects and extra outlines.

| Placement             | Artwork                                                  | Treatment                                                                                     |
| --------------------- | -------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Sign-in               | [BrandMark](../../src/BrandMark.tsx) beside BetweenUs    | 40 by default, 42 on sign-in. Corner radius is a quarter of the size. Announce the name once. |
| App icon and favicon  | [Square icon](../../assets/brand/icon.svg)               | Cream `#FFF5DE` on green `#174E3D`. Keep the full square opaque.                              |
| Android adaptive icon | [Foreground](../../assets/brand/adaptive-foreground.svg) | Preserve the transparent margins over the green background.                                   |
| Splash                | [Badge](../../assets/brand/badge.svg)                    | Preserve the rounded field and transparent surround.                                          |

Use the [original paths](../../assets/brand/mark.svg) and [export instructions](../../assets/brand/README.md) for artwork updates. Keep the logo off routine page headers. Let the current title or selected tab identify the screen.

### Write from the reader’s perspective

- Use sentence case for actions. Lead with the verb and name the object when it matters. Good examples include **Send code**, **Save expense** and **Delete permanently**.
- Use **Home**, **People**, **Spaces** and **Settings** for the tabs. Use **Personal**, **Debts**, **Recurring Events** and **Shared Expenses** in the private ledger. Keep internal terms such as `vault` out of new copy.
- Use “I” for choices such as **I lent money**. Use “you” for outcomes such as **Sam owes you AED 37.06**. Say **Mark as paid** when recording a payment. Never imply the app moved money or contacted someone unless it did.
- Explain what will change before a destructive action. “Archiving marks all unpaid shares as paid. They stay paid if you reactivate this space.” Pair the consequence with an explicit action and a safe way out.
- Give a recovery step in errors. “We couldn’t save this expense. Check your connection and try again.” Keep the draft available.

### Example • One event, two perspectives

If Sam paid for football and your unpaid share is AED 37.06, Home shows **You owe Sam · AED 37.06**. The group’s AED 592.94 outstanding belongs in the event detail. If you paid, Home shows what others still owe you, excluding your own share. See [Home](../../src/offline/LedgerOverview.tsx) and [the balance colors](foundations.md#showing-money).

## UI review checklist

Apply the items that match the change. Record the platform, OS, viewport or device, what you checked and what remains untested. Use sample data for screenshots.

- [ ] The screen uses the existing mark, product terminology, shared components and named theme colors. Check both Light and Dark, including a change through System.
- [ ] The main action is clear. Labels, amounts and names remain readable at large text sizes and on a narrow phone. Check keyboard overlap, scrolling and safe areas.
- [ ] A user can tell who owes whom without color. Verify zero, missing rates, long amounts and both directions as applicable.
- [ ] Check loading, empty, selected, pressed, disabled, validation, failure and retry states. Ensure repeated taps cannot submit twice.
- [ ] Check accessible names, roles, state and focus order with VoiceOver or TalkBack. Check Reduce Motion and Reduce Transparency independently.
- [ ] Back, cancelled swipe, sheet dismissal and switching tabs preserve or discard the right state. Check the native glass presentation and the solid fallback on the relevant platforms.
- [ ] Document intentional design changes here. Distinguish native-device checks from web previews.

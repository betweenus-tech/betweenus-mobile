# Visual foundations

[Brandbook](README.md) · [Controls](controls.md) · [Liquid Glass and navigation](glass-and-navigation.md)

## Color palette

The UI uses **15 distinct solid colors across both themes**. The cream in the original logo is reserved for artwork. Shadows and dimming layers use translucent black. Native glass can vary with content.

Use [the theme](../../src/appearance/colors.ts) through `useUi()` or [useAppearance()](../../src/appearance/AppearanceProvider.tsx). Choose the role by purpose, even when two roles share a value. For example, use `action` for a filled Save button and `accent` for a link. Keep hex values out of screens.

| Roles                                                | Light     | Dark      | Use                                                                      |
| ---------------------------------------------------- | --------- | --------- | ------------------------------------------------------------------------ |
| `paper`                                              | `#f2f3f5` | `#090b0b` | Page background                                                          |
| `surface`, `nav`                                     | `#ffffff` | `#202323` | Cards, fields and solid navigation fallback                              |
| `ink`                                                | `#202323` | `#ffffff` | Headings, names, entered values                                          |
| `muted`, `placeholder`                               | `#515b5a` | `#bac2bf` | Supporting text and input hints                                          |
| `line`, `pale`, `selected`, `selection`, `highlight` | `#d8eae3` | `#33473f` | Separators, pressed rows, icon tiles, text selection and split summaries |
| `inputBorder`, `switchTrack`, `balanceLine`          | `#77827e` | `#77827e` | Input edges, off tracks and balance dividers                             |
| `action`, `accent`                                   | `#174e3d` | `#91dfbf` | Primary fill, active icons, interactive text and receivables             |
| `onAction`, `switchThumb`                            | `#ffffff` | `#202323` | Content on primary fills and switch thumbs                               |
| `payable`                                            | `#974522` | `#ffbb97` | You owe, on ordinary surfaces                                            |
| `balance`                                            | `#174e3d` | `#174e3d` | Balance card in both themes                                              |
| `onBalance`                                          | `#ffffff` | `#ffffff` | Neutral amounts and primary balance text                                 |
| `onBalanceMuted`                                     | `#d8eae3` | `#d8eae3` | Balance labels and explanation                                           |
| `onBalanceReceivable`                                | `#91dfbf` | `#91dfbf` | Owed to you on the balance card                                          |
| `onBalancePayable`                                   | `#ffbb97` | `#ffbb97` | You owe on the balance card                                              |
| `errorText`                                          | `#88283b` | `#ffd6db` | Error and destructive labels                                             |
| `errorSurface`                                       | `#ffd6db` | `#88283b` | Error and destructive backgrounds                                        |

Prefer an existing color for any new role. Check both themes in [the appearance tests](../../test/appearance.test.ts) and on the rendered component. Aim for at least 4.5 to 1 for regular text and 3 to 1 for essential control boundaries. Never rely on color alone.

## Showing money

Use [BalanceColumns](../../src/currency/Amounts.tsx) on the green Home and Shared requests cards. Use `BalanceTotals` or `BalanceLines` for ordinary surfaces. Show both directions in the space currency on the Spaces list.

- Keep **Owed to you** and **You owe** separate. Use green or mint for incoming amounts, rust or peach for outgoing amounts. Reserve red for errors and destructive actions.
- Use the corresponding `onBalance…` colors on green. Keep zero neutral. Show an em dash while a total is unknown and explain missing rates.
- Announce each balance direction with the displayed currency and amount, including zero. Announce an unknown amount as unavailable. Keep test selectors separate from spoken labels.
- Home’s Outstanding groups use the same directions as the totals. Include only open amounts involving the viewer. Keep archived spaces and the payer’s own share out of receivables.
- Use [money](../../src/currency/model.ts) and [AmountEstimate](../../src/currency/Amounts.tsx) to preserve precision, currency codes and the approximation sign. Keep the original amount visible.

## Type

Use the platform system font and [shared styles](../../src/offline/ui.tsx). All sizes are React Native logical units. Respect text scaling. Let rows wrap before shrinking or hiding the amount.

| Style                | Size     | Weight  | Detail                                |
| -------------------- | -------- | ------- | ------------------------------------- |
| `s.brand`            | 24       | 700     | BetweenUs wordmark                    |
| `s.title`            | 29       | 600     | Page title, 35 line height            |
| `s.section`          | 21       | 600     | Section or form heading               |
| `s.cardTitle`        | 17       | 600     | Row name or card title                |
| `s.amount`           | 33       | 600     | Standalone amount. Home pairs use 24. |
| `s.input`            | 16       | Regular | Editable text                         |
| `s.body`             | 15       | Regular | Supporting copy, 22 line height       |
| `s.buttonText`       | 14 or 18 | 600     | Standard or large action              |
| `s.label`            | 13       | 600     | Field name or contextual action       |
| `s.small`            | 12       | Regular | Metadata, 18 line height              |
| `s.eyebrow`, `s.tag` | 10       | 700     | Short uppercase labels only           |

## Layout and shape

Use [controlRadius](../../src/appearance/shape.ts) for buttons, inputs, choices, selectors and grouped lists. The shared value is **16**. Cards use 24. Back, Close and the floating plus are circles. The tab bar and its indicator have their own [glass geometry](glass-and-navigation.md#tab-bar-and-motion).

| Container               | Layout                                                                                                                      |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `s.page`                | Centered, maximum width 760, inset 20, bottom padding 28, gap 18. Allow extra room for floating actions.                    |
| `s.formBody`            | Centered, maximum width 650, horizontal inset 24, top 12, bottom 60, gap 18. Align the header and footer to the same edges. |
| `s.card`                | Padding 16, gap 9, one-unit outline. Group related information.                                                             |
| `s.list`                | One clipped surface with inset hairlines. Avoid putting each row in a separate card.                                        |
| `s.row`, `s.rowBetween` | Wrap peers with gap 10. Leave 12 between a leading title and trailing value or action.                                      |

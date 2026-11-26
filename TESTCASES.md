# Test Cases

Legend: **P** = priority (H/M/L). Roles: Guest, Shopper, Admin. Cashfree sandbox test cards/UPI come from Cashfree docs.

## 1. Authentication
| ID | Scenario | Steps | Expected | P |
|---|---|---|---|---|
| AUTH-01 | Register valid | Fill name/email/password → submit | Account created, logged in | H |
| AUTH-02 | Duplicate email | Register existing email | Error 409 shown | H |
| AUTH-03 | Invalid email/short password | Submit | Inline validation error | M |
| AUTH-04 | Login valid | Enter credentials | Redirect home, navbar shows user | H |
| AUTH-05 | Login wrong password | Submit | "Invalid credentials", no token | H |
| AUTH-06 | Google sign-in | Click Google, pick account | Logged in | M |
| AUTH-07 | Protected route as guest | Open `/checkout` | Redirect to `/login` | H |
| AUTH-08 | Logged-in opens `/login` | Navigate | Redirect to `/` | L |
| AUTH-09 | Expired/invalid JWT | Tamper token, call `/api/cart` | 401 | H |
| AUTH-10 | Shopper calls admin API | GET `/api/admin/orders` | 403 | H |

## 2. Catalog
| ID | Scenario | Expected | P |
|---|---|---|---|
| CAT-01 | Home loads products (skeletons then cards) | Cards render | H |
| CAT-02 | Search by name / `/` focuses search | Matching results | M |
| CAT-03 | Filter category, brand, price; sort | Results update, URL reflects filters | M |
| CAT-04 | Product detail | Gallery, specs, reviews, stock shown | H |
| CAT-05 | Invalid product id | Not-found page | M |
| CAT-06 | Recently viewed | Visited items listed | L |
| CAT-07 | Backend down | ErrorState with Retry | M |

## 3. Cart & wishlist
| ID | Scenario | Expected | P |
|---|---|---|---|
| CART-01 | Add to cart (logged in) | MiniCart count increments | H |
| CART-02 | Add as guest | Login prompt, item added after login | M |
| CART-03 | Quantity above stock | Capped/409 message | H |
| CART-04 | Remove item (confirm) | Item removed, totals update | H |
| CART-05 | Totals | Subtotal, 18% GST, shipping correct | H |
| CART-06 | Cart persists across reload | Same items | M |
| WISH-01 | Toggle wishlist | Saved/removed, wishlist page matches | M |

## 4. Checkout
| ID | Scenario | Expected | P |
|---|---|---|---|
| CHK-01 | Empty cart `/checkout` | "Your cart is empty" | H |
| CHK-02 | Address validation | Errors for blank name, bad phone/PIN/email | H |
| CHK-03 | Saved address select | Fields prefilled | M |
| CHK-04 | Billing same as delivery toggle | Billing hidden/shown | L |
| CHK-05 | Step navigation | Cannot jump to unreached step; Edit links work | M |
| CHK-06 | Draft restore | Reload mid-checkout, details restored | M |
| CHK-07 | Leave checkout prompt | Confirm dialog on nav/back/close | M |
| CHK-08 | Payment options | COD, UPI, Card visible; Cashfree note for online | H |
| CHK-09 | Review page | Address, payment, items, totals correct | H |
| CHK-10 | Price changed during checkout | Warning listing changes, no order | H |
| CHK-11 | Stock drops to 0 | "No longer available" message | H |
| CHK-12 | Offline | Banner shown, Place order disabled | M |
| CHK-13 | Double-click Place order | Only one order created | H |

## 5. COD flow
| ID | Steps | Expected | P |
|---|---|---|---|
| COD-01 | Select COD → Place order | Order PLACED, payment PENDING, confirmation page | H |
| COD-02 | Cart and stock | Cart emptied, stock reduced | H |
| COD-03 | Admin marks DELIVERED | Payment auto PAID | H |
| COD-04 | No "Pay now" for COD | Button absent | M |

## 6. Cashfree payments
| ID | Scenario | Steps | Expected | P |
|---|---|---|---|---|
| PAY-01 | UPI success | Select UPI → Place order → pay with sandbox success | Return page → order page "Payment successful", payment PAID, txn ref `CF-…` | H |
| PAY-02 | Card success | Sandbox test card | Same as PAY-01 | H |
| PAY-03 | Payment failed | Use failure test card/UPI | Order stays PENDING, "Pay now" shown | H |
| PAY-04 | User cancels on Cashfree | Click back/cancel | Order PENDING, retry possible | H |
| PAY-05 | Pay now retry | Click Pay now, pay | PAID; new cfOrderId each attempt | H |
| PAY-06 | Verify tampering | POST verify with another user's cfOrderId | 404 | H |
| PAY-07 | Invalid cfOrderId | POST verify `abc` | 400 | M |
| PAY-08 | Verify unpaid order | Verify before paying | Status stays PENDING | H |
| PAY-09 | Verify twice | Reload return page | Idempotent, still PAID | M |
| PAY-10 | Session for COD order | POST session | 409 | M |
| PAY-11 | Session for cancelled order | POST session | 409 | M |
| PAY-12 | Wrong/missing Cashfree keys | Start payment | Error shown on order page, order kept | M |
| PAY-13 | No leave-prompt on redirect | Place online order | No "Leave checkout?" popup | M |

## 7. Orders & invoice
| ID | Scenario | Expected | P |
|---|---|---|---|
| ORD-01 | My Orders lists all orders, newest first, with status | Matches DB | H |
| ORD-02 | Open order | Items, totals, address, payment, status | H |
| ORD-03 | Another user's order id | Not found | H |
| ORD-04 | Order shows fresh payment status after return | PAID not stale | H |
| INV-01 | Download invoice (PAID) | Print window with correct items, GST, total, txn ref | H |
| INV-02 | Invoice hidden when not PAID | No button | M |
| INV-03 | Special characters in name/address | Escaped correctly | L |

## 8. Admin
| ID | Scenario | Expected | P |
|---|---|---|---|
| ADM-01 | Admin login | Admin area accessible | H |
| ADM-02 | Create product with image | Appears in catalog | H |
| ADM-03 | Edit/delete product | Changes reflected | H |
| ADM-04 | Order PLACED→SHIPPED→DELIVERED | Allowed | H |
| ADM-05 | Invalid transition (DELIVERED→SHIPPED) | 409 | H |
| ADM-06 | Cancel order | Stock restored; PAID→REFUNDED, PENDING→CANCELLED | H |
| ADM-07 | Payment status change rules | Only allowed transitions | M |

## 9. GridBot
| ID | Scenario | Expected | P |
|---|---|---|---|
| BOT-01 | Ask for product suggestions | Relevant reply | L |
| BOT-02 | Gemini key missing/error | Friendly error, no crash | L |

## 10. Non-functional
| ID | Scenario | Expected |
|---|---|---|
| NF-01 | Responsive (mobile/tablet/desktop) | No horizontal scroll, usable checkout |
| NF-02 | Keyboard & screen reader | Focus order, aria labels on steps/radios |
| NF-03 | Concurrent last-unit purchase (2 users) | One succeeds, other gets 409 |
| NF-04 | Secrets | No keys or card data in localStorage/logs |
| NF-05 | Swagger loads | `/swagger-ui.html` OK in dev |

## 11. Existing automated tests (backend)
`GadgetStoreApiTest`, `CheckoutServiceTest`, `PaymentServiceTest`, `ProductCatalogServiceTest`, `OrderQueryServiceTest`, `JwtServiceTest`. Suggested additions: `CashfreeServiceTest` (mock `RestClient`: PAID, unpaid, amount mismatch, foreign user, bad id).

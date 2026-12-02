# Business Logic and Availability

Each section lists what to look for, how to tell a real problem from a safe use, and what to check next. The code samples show the shape of a problem. They are not search strings.

- **Race conditions (TOCTOU)**: a check and the action that depends on it are not atomic, for example reading a balance and then deducting from it. Look for coupon redemption, balance changes, stock, and "one per user" rules. A transaction with a row lock, a unique constraint, or an atomic update fixes it.
- **Integer and precision errors**: money in floating point, overflow in a quantity or a price, a negative amount.
- **Missing rate limits**: login, two-factor codes, password reset, email and SMS sending, and expensive operations.
- **Predictable identifiers**: sequential IDs help enumeration only when authorization is also missing, so report them as LOW unless there is a BOLA finding.
- **Workflow bypass**: a step that the client can skip, such as a payment, a verification, or an approval, because the server does not check the state.

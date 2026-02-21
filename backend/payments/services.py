from datetime import date, datetime
from decimal import Decimal

from django.utils import timezone

from listings.models import Booking
from payments.models import Payment


FIXED_TERM_LEASES = {"6-months", "12-months", "24-months"}


def _period_start(year: int, month: int) -> date:
    return date(year, month, 1)


def _add_months(year: int, month: int, delta: int = 1) -> tuple[int, int]:
    total = (year * 12 + (month - 1)) + delta
    return total // 12, (total % 12) + 1


def _to_period(value: date | datetime) -> tuple[int, int]:
    if isinstance(value, datetime):
        return value.year, value.month
    return value.year, value.month


def _booking_cycle_start(booking: Booking) -> date:
    if booking.move_in_at:
        return booking.move_in_at.date()
    if booking.start_date:
        return booking.start_date
    return timezone.localdate(booking.created_at) if booking.created_at else timezone.localdate()


def _first_recurring_period(booking: Booking) -> tuple[int, int]:
    start = _booking_cycle_start(booking)
    return _add_months(start.year, start.month, 1)


def _last_chargeable_period(booking: Booking) -> tuple[int, int] | None:
    if booking.move_out_date:
        return booking.move_out_date.year, booking.move_out_date.month
    return None


def _is_period_chargeable(booking: Booking, year: int, month: int) -> bool:
    if booking.status != "active":
        return False
    if not booking.listing:
        return False
    if booking.listing.lease_term in FIXED_TERM_LEASES:
        return False

    first_year, first_month = _first_recurring_period(booking)
    if (year, month) < (first_year, first_month):
        return False

    last = _last_chargeable_period(booking)
    if last and (year, month) > last:
        return False

    return True


def ensure_rent_payment_for_period(booking: Booking, year: int, month: int) -> tuple[Payment | None, bool]:
    """
    Ensure a single monthly-rent payment exists for a booking period.
    Returns: (payment or None, created_flag)
    """
    if not _is_period_chargeable(booking, year, month):
        return None, False

    existing = Payment.objects.filter(
        booking=booking,
        payment_type="rent",
        billing_year=year,
        billing_month=month,
    ).first()
    if existing:
        return existing, False

    listing = booking.listing
    if not listing or not listing.landlord_id:
        return None, False

    period_start = _period_start(year, month)
    payment = Payment.objects.create(
        payer=booking.student,
        payee=listing.landlord,
        amount=booking.monthly_rent or Decimal("0"),
        payment_type="rent",
        listing=listing,
        booking=booking,
        status="pending",
        due_date=timezone.make_aware(datetime.combine(period_start, datetime.min.time()), timezone.get_current_timezone()),
        billing_year=year,
        billing_month=month,
        reference=f"rent_{booking.id}_{year}{month:02d}_{timezone.now().strftime('%Y%m%d%H%M%S%f')}",
    )
    return payment, True


def ensure_due_rent_payments_for_student(student) -> int:
    """
    On-demand generation:
    - Ensure current period rent exists for active month-to-month bookings.
    - If current period is already completed, also create next period (early pay support).
    """
    now = timezone.localdate()
    created_count = 0
    bookings = (
        Booking.objects.select_related("listing")
        .filter(student=student, status="active")
    )
    for booking in bookings:
        first_year, first_month = _first_recurring_period(booking)
        target_year, target_month = now.year, now.month
        if (target_year, target_month) < (first_year, first_month):
            target_year, target_month = first_year, first_month

        current_payment, created = ensure_rent_payment_for_period(booking, target_year, target_month)
        created_count += int(created)

        if current_payment and current_payment.status == "completed":
            next_year, next_month = _add_months(target_year, target_month, 1)
            _, next_created = ensure_rent_payment_for_period(booking, next_year, next_month)
            created_count += int(next_created)

    return created_count


def ensure_due_rent_payments_for_all_active_bookings() -> int:
    """
    Scheduler/manual command generation for the current billing period.
    """
    now = timezone.localdate()
    created_count = 0
    bookings = Booking.objects.select_related("listing").filter(status="active")
    for booking in bookings:
        _, created = ensure_rent_payment_for_period(booking, now.year, now.month)
        created_count += int(created)
    return created_count

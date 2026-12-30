from django.db import IntegrityError
from django.http import JsonResponse


class ApiIntegrityMiddleware:

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        return self.get_response(request)

    def process_exception(self, request, exception):

        if not request.path.startswith("/api/"):
            return None

        if not isinstance(exception, IntegrityError):
            return None

        cause = exception.__cause__

        diagnostic = getattr(cause, "diag", None)

        constraint = getattr(
            diagnostic,
            "constraint_name",
            None
        )

        messages = {
            "uq_active_cycle_per_plot":
                "This plot already has an active crop cycle.",

            "ck_completed_cycle_application_dates":
                "A recorded input application occurs after the final harvest date."
        }

        if constraint in messages:

            return JsonResponse(
                {"error": messages[constraint]},
                status=409
            )

        return None
from pathlib import Path

from django.http import FileResponse, HttpResponse

from django.views.decorators.http import require_safe


@require_safe
def index(request):

    file_path = (
        Path(__file__).resolve().parent.parent
        / "frontend"
        / "dist"
        / "index.html"
    )

    if not file_path.exists():

        return HttpResponse(
            "Frontend has not been built.",
            status=503
        )

    response = FileResponse(
        open(file_path, "rb"),
        content_type="text/html"
    )

    response["Cache-Control"] = "no-store"

    return response
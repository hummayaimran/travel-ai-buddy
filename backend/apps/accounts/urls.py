from django.urls import path

from .views import (
    delete_account_view,
    forgot_password_view,
    google_login_view,
    login_view,
    logout_view,
    me_view,
    register_view,
    reset_password_view,
)

urlpatterns = [
    path("register/", register_view, name="auth-register"),
    path("login/", login_view, name="auth-login"),
    path("google/", google_login_view, name="auth-google"),
    path("logout/", logout_view, name="auth-logout"),
    path("me/", me_view, name="auth-me"),
    path("forgot-password/", forgot_password_view, name="auth-forgot-password"),
    path("reset-password/", reset_password_view, name="auth-reset-password"),
    path("delete-account/", delete_account_view, name="auth-delete-account"),
]
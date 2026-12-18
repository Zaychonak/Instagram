from django.contrib import admin
from django.contrib.auth.admin import UserAdmin
from django.contrib.auth.forms import AdminUserCreationForm

from .models import Follow, User


class CreateUserForm(AdminUserCreationForm):
    class Meta(AdminUserCreationForm.Meta):
        model = User
        fields = ("username", "email")


@admin.register(User)
class ProfileAdmin(UserAdmin):
    add_form = CreateUserForm
    add_fieldsets = UserAdmin.add_fieldsets + (("Контакты", {"fields": ("email",)}),)
    fieldsets = UserAdmin.fieldsets + (("Профиль", {"fields": ("avatar", "bio", "is_private")}),)

admin.site.register(Follow)

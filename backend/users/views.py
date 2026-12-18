from django.db import IntegrityError, transaction
from django.db.models import Count, IntegerField, OuterRef, Subquery
from django.db.models.functions import Coalesce
from django.shortcuts import get_object_or_404
from rest_framework import generics, mixins, serializers, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response

from content.models import Post
from .models import Follow, User
from .permissions import IsProfileOwnerOrReadOnly
from .serializers import ProfileSerializer, RegistrationSerializer


class RegisterView(generics.CreateAPIView):
    permission_classes = [AllowAny]
    serializer_class = RegistrationSerializer


def count_related(queryset, field):
    grouped = queryset.filter(**{field: OuterRef("pk")}).order_by().values(field).annotate(total=Count("pk"))
    return Coalesce(Subquery(grouped.values("total"), output_field=IntegerField()), 0)


class ProfileViewSet(mixins.RetrieveModelMixin, mixins.UpdateModelMixin, viewsets.GenericViewSet):
    serializer_class = ProfileSerializer
    permission_classes = [IsAuthenticated, IsProfileOwnerOrReadOnly]
    lookup_value_regex = "[0-9]+"

    def get_queryset(self):
        accepted = Follow.objects.filter(status=Follow.Status.ACCEPTED)
        return User.objects.filter(is_active=True).annotate(
            follow_status=Subquery(Follow.objects.filter(follower=self.request.user, following=OuterRef("pk")).values("status")[:1]),
            posts_count=count_related(Post.objects.filter(is_archived=False), "author"),
            followers_count=count_related(accepted, "following"),
            following_count=count_related(accepted, "follower"),
        ).order_by("pk")

    @transaction.atomic
    def perform_update(self, serializer):
        user = User.objects.select_for_update(no_key=True).get(pk=serializer.instance.pk)
        serializer.instance = user
        was_private = user.is_private
        try:
            with transaction.atomic():
                serializer.save()
        except IntegrityError as exc:
            raise serializers.ValidationError({"username": "Имя уже занято."}) from exc
        if was_private and not user.is_private:
            user.incoming.filter(status=Follow.Status.PENDING).update(status=Follow.Status.ACCEPTED)
        serializer.instance = self.get_queryset().get(pk=user.pk)

    @action(detail=False, methods=["get"])
    def me(self, request):
        return Response(self.get_serializer(self.get_queryset().get(pk=request.user.pk)).data)

    def user_page(self, queryset):
        page = self.paginate_queryset(queryset)
        return self.get_paginated_response(self.get_serializer(page, many=True).data)

    @action(detail=False, methods=["get"], url_path="requests")
    def requests(self, request):
        return self.user_page(self.get_queryset().filter(outgoing__following=request.user,
                                                         outgoing__status=Follow.Status.PENDING))

    def connections(self, request, incoming):
        target = self.get_object()
        if target.is_private and target != request.user and not target.incoming.filter(
            follower=request.user, status=Follow.Status.ACCEPTED
        ).exists():
            raise PermissionDenied("Список доступен подтверждённым подписчикам.")
        relation = "outgoing" if incoming else "incoming"
        other = "following" if incoming else "follower"
        return self.user_page(self.get_queryset().filter(**{
            f"{relation}__{other}": target, f"{relation}__status": Follow.Status.ACCEPTED,
        }))

    @action(detail=True, methods=["get"])
    def followers(self, request, pk=None):
        return self.connections(request, incoming=True)

    @action(detail=True, methods=["get"])
    def following(self, request, pk=None):
        return self.connections(request, incoming=False)

    @action(detail=True, methods=["post", "delete"], permission_classes=[IsAuthenticated])
    @transaction.atomic
    def follow(self, request, pk=None):
        target = get_object_or_404(User.objects.select_for_update(no_key=True), pk=pk, is_active=True)
        if target == request.user:
            raise serializers.ValidationError("Нельзя подписаться на себя.")
        pair = dict(follower=request.user, following=target)
        if request.method == "DELETE":
            Follow.objects.filter(**pair).delete()
            return Response(status=status.HTTP_204_NO_CONTENT)
        initial = Follow.Status.PENDING if target.is_private else Follow.Status.ACCEPTED
        relation, created = Follow.objects.get_or_create(**pair, defaults={"status": initial})
        return Response({"status": relation.status}, status=201 if created else 200)

    @action(detail=True, methods=["post", "delete"], url_path="request", permission_classes=[IsAuthenticated])
    @transaction.atomic
    def decide_request(self, request, pk=None):
        target = User.objects.select_for_update(no_key=True).get(pk=request.user.pk)
        relation = get_object_or_404(Follow, following=target, follower_id=pk, status=Follow.Status.PENDING)
        if request.method == "DELETE":
            relation.delete()
            return Response(status=status.HTTP_204_NO_CONTENT)
        relation.status = Follow.Status.ACCEPTED
        relation.save(update_fields=["status"])
        return Response({"status": relation.status})

    def list(self, request):
        from django.db.models import Q
        term = request.query_params.get("q", "").strip()
        qs = self.get_queryset().exclude(pk=request.user.pk)
        if term:
            qs = qs.filter(Q(username__icontains=term) | Q(full_name__icontains=term))
        return self.user_page(qs)

    @action(detail=False, methods=["get"], url_path=r"by-name/(?P<username>[^/]+)")
    def by_name(self, request, username):
        target = get_object_or_404(self.get_queryset(), username=username)
        data = self.get_serializer(target).data
        data["follow_status"] = target.incoming.filter(follower=request.user).values_list("status", flat=True).first()
        return Response(data)

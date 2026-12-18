from django.contrib import admin

from .models import Bookmark, Comment, Like, Post, PostMedia, Story

admin.site.register([Post, PostMedia, Like, Comment, Bookmark, Story])

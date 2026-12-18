from django.db import migrations


class Migration(migrations.Migration):
    dependencies = [("content", "0001_initial")]
    operations = [
        migrations.RunSQL(
            "ALTER TABLE content_comment ADD CONSTRAINT comment_parent_same_post "
            "FOREIGN KEY (parent_id, post_id) REFERENCES content_comment (id, post_id)",
            "ALTER TABLE content_comment DROP CONSTRAINT comment_parent_same_post",
        )
    ]

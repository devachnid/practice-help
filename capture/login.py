# Run as: manage.py shell -c "exec(open('capture/login.py').read())"
# Env: PERSONA_EMAIL, and on Shift Central PERSONA_ALL_TEAMS=1 for managers.
# Signs the person in as a real sign-in would and prints only the session key.
import os

from django.contrib.auth import get_user_model
from django.test import Client

_email = os.environ["PERSONA_EMAIL"]
_User = get_user_model()
_user = _User.objects.filter(email__iexact=_email).first()
if _user is None:
    _user = _User.objects.create_user(email=_email)

try:
    from people.models import Person
except ImportError:
    Person = None  # Practice HR: no Person model

if Person is not None:
    # Shift Central: what accounts/oidc.py sets at each sign-in.
    _person = Person.objects.get(email__iexact=_email)
    _user.hr_employee_id = _person.hr_employee_id
    _user.is_all_teams_manager = os.environ.get("PERSONA_ALL_TEAMS") == "1"
    _user.save()
    if _person.user_id != _user.pk:
        Person.objects.filter(user=_user).exclude(pk=_person.pk).update(user=None)
        _person.user = _user
        _person.save(update_fields=["user"])

_client = Client()
_client.force_login(_user, backend="django.contrib.auth.backends.ModelBackend")
print(_client.session.session_key)

from rest_framework import serializers
from .models import User, Student, Landlord
from djoser.serializers import UserCreateSerializer as BaseUserCreateSerializer

class UserCreateSerializer(BaseUserCreateSerializer):
    role = serializers.CharField(default='student', required=False)

    class Meta(BaseUserCreateSerializer.Meta):
        model = User
        fields = ('id', 'email', 'first_name', 'last_name', 'password', 'role', 'phone')

class UserSerializer(serializers.ModelSerializer):
    name = serializers.SerializerMethodField()
    
    class Meta:
        model = User
        fields = ["id", "email", "role", "requested_role", "phone", "first_name", "last_name", "name"]
    
    def get_name(self, obj):
        return obj.get_full_name() or obj.email

class StudentSerializer(serializers.ModelSerializer):
    user = UserSerializer()
    class Meta:
        model = Student
        fields = ["id", "user", "university", "student_id"]

class LandlordSerializer(serializers.ModelSerializer):
    user = UserSerializer()
    class Meta:
        model = Landlord
        fields = ["id", "user", "national_id"]


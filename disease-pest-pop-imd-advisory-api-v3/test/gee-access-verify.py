import json
import os
import ee
from dotenv import load_dotenv
from google.oauth2 import service_account

# 1. Load variables from .env file
load_dotenv()

gee_project = os.getenv("GEE_PROJECT")
gee_creds_raw = os.getenv("GEE_CREDENTIALS")

try:
    # 2. Verify variables exist
    if not gee_project or not gee_creds_raw:
        raise ValueError("Missing required environment variables: GEE_PROJECT or GEE_CREDENTIALS")

    print("🔄 Authenticating using Google OAuth2 Service Account...")

    # 3. Parse the raw JSON string from .env into a dictionary
    key_dict = json.loads(gee_creds_raw)

    # 4. Create official Google OAuth2 credentials
    credentials = service_account.Credentials.from_service_account_info(
        key_dict,
        scopes=["https://www.googleapis.com/auth/earthengine"]
    )

    # 5. Initialize Earth Engine using Google Credentials
    ee.Initialize(credentials=credentials, project=gee_project)
    print("✅ Successfully authenticated Earth Engine via Service Account!")

except Exception as e:
    print(f"❌ An error occurred: {e}")
import paramiko
import time

HEADNODE_IP = "10.1.0.176"
PASSWORD = "1234"
START_USER = 1
END_USER = 50
SSH_TIMEOUT = 5

def run_ssh_command(username, command):
    client = paramiko.SSHClient()
    client.set_missing_host_key_policy(paramiko.AutoAddPolicy())

    try:
        client.connect(
            hostname=HEADNODE_IP,
            username=username,
            password=PASSWORD,
            timeout=SSH_TIMEOUT
        )

        stdin, stdout, stderr = client.exec_command(command)
        output = stdout.read().decode()
        error = stderr.read().decode()

        client.close()

        return output if output.strip() else error

    except Exception as e:
        return f"ERROR: {e}"

print("🔍 Checking Kubernetes pods for users 1–50")
print("=" * 60)

for i in range(START_USER, END_USER + 1):
    user = f"dgx-s-user{i}"
    namespace = f"dgx-s-user{i}-restricted"

    print(f"\n👤 User: {user}")
    print(f"📦 Namespace: {namespace}")
    print("-" * 50)

    kubectl_cmd = (
        f"kubectl get pods -n {namespace} "
        "-o custom-columns=NAME:.metadata.name,"
        "STATUS:.status.phase,"
        "GPUS:.spec.containers[*].resources.requests.nvidia\\.com/gpu,"
        "AGE:.metadata.creationTimestamp"
    )

    result = run_ssh_command(user, kubectl_cmd)
    print(result.strip())

    time.sleep(0.2)  # small delay to avoid flooding SSH

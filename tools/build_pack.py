# Builds packs/objectives.json and packs/acronyms.json for Blue Team Arcade.
# 801 set: CompTIA SY0-801 Acronym List (doc v2.0), wording as published; 106 entries.
# obj tags: map="pdf" = objective(s) whose bullets contain the term (lookup against doc v2.0);
#           map="claude" = term not in any objective body (or extended item); tag is Claude's topic mapping.
import json, re, sys
out = sys.argv[1]
OBJ = [
 ("1","General Security Concepts",16,[
  ("1.1","Explain security concepts and controls."),
  ("1.2","Given a scenario, demonstrate the impact of change management processes on security."),
  ("1.3","Explain the importance of using appropriate cryptographic solutions.")]),
 ("2","Threats, Vulnerabilities, and Attacks",24,[
  ("2.1","Explain characteristics of threats and vulnerabilities."),
  ("2.2","Describe common threat actors and motivations."),
  ("2.3","Describe threat vectors and sources."),
  ("2.4","Explain types of vulnerabilities and attack surfaces."),
  ("2.5","Given a scenario, analyze indicators of malicious activity."),
  ("2.6","Summarize threats and vulnerabilities associated with artificial intelligence (AI) usage.")]),
 ("3","Security Architecture",19,[
  ("3.1","Compare and contrast security implications of different architecture models."),
  ("3.2","Given a scenario, manage the security architecture to best protect the infrastructure."),
  ("3.3","Summarize concepts and strategies used to protect data."),
  ("3.4","Explain the importance of resilience and recovery in security architecture.")]),
 ("4","Security Operations",27,[
  ("4.1","Given a scenario, apply mitigating controls, techniques, and solutions to secure the environment."),
  ("4.2","Explain the security implications of proper hardware, software, and data asset management."),
  ("4.3","Given a scenario, perform tasks associated with vulnerability management."),
  ("4.4","Explain security alerting and monitoring concepts and tools."),
  ("4.5","Given a scenario, apply concepts related to identity and access management."),
  ("4.6","Given a scenario, apply automation and orchestration solutions to secure operations."),
  ("4.7","Summarize concepts associated with incident response activities."),
  ("4.8","Given a scenario, use data, artifacts and sources to support a security investigation.")]),
 ("5","Security Program Management and Oversight",14,[
  ("5.1","Explain the importance of governance, risk, and compliance artifacts."),
  ("5.2","Explain the impact of risk management processes on the security of the organization."),
  ("5.3","Explain the assessment and management processes associated with third-party risk."),
  ("5.4","Summarize elements of effective security compliance."),
  ("5.5","Explain concepts associated with audit and assessment activities."),
  ("5.6","Given a scenario, apply security awareness concepts to improve organizational security.")]),
]
objs = {"exam":"SY0-801","source":"CompTIA SY0-801 V8 Exam Objectives, document version 2.0 (IDs and titles)","domains":[]}
ids=set()
for did,name,w,os in OBJ:
    objs["domains"].append({"id":did,"name":name,"weight":w,"objectives":[{"id":i,"title":t} for i,t in os]})
    ids |= {i for i,_ in os}
assert len(ids)==27

# (acronym, expansion, objectives, map, alt)
OFF = """AAA|Authentication, Authorization, and Accounting|1.1
AI|Artificial Intelligence|2.6,4.6
ALE|Annualized Loss Expectancy|5.2
AML/CTF|Anti-money Laundering/Counter-terrorism Financing|5.4
APT|Advanced Persistent Threat|2.3
ARO|Annualized Rate of Occurrence|5.2
AUP|Acceptable Use Policy|5.1
BEC|Business Email Compromise|5.6
BIMI|Brand Indicators for Message Identification|4.1
BIOS|Basic Input/Output System|*2.4
BYOD|Bring Your Own Device|5.1,5.6
CAB|Change Advisory Board|1.2
CAPTCHA|Completely Automated Public Turing test to tell Computers and Humans Apart|2.3
CI/CD|Continuous Integration and Continuous Deployment|4.6
CIA|Confidentiality, Integrity, and Availability|1.1
CRL|Certificate Revocation List|1.3
CSPM|Cloud Security Posture Management|4.3
CSR|Certificate Signing Request|1.3
CVE|Common Vulnerabilities and Exposures|2.1
CVSS|Common Vulnerability Scoring System|2.1
CWE|Common Weakness Enumeration|*2.1
DDoS|Distributed Denial of Service|2.5
DHCP|Dynamic Host Configuration Protocol|*3.2
DKIM|DomainKeys Identified Mail|4.1
DLP|Data Loss Prevention|4.1,4.4
DMARC|Domain-based Message Authentication, Reporting, and Conformance|4.1
DNS|Domain Name System|2.5
DoS|Denial of Service|2.5
EDR|Endpoint Detection and Response|4.1
EOI|Expression of Interest|5.3
GBIC|Gigabit Interface Converter|*3.2
gMSA|Group Managed Service Account|3.2
HIDS|Host-based Intrusion Detection System|4.1
HIPS|Host-based Intrusion Prevention System|4.1
HR|Human Resources|4.8
IaC|Infrastructure as Code|3.1
IDS|Intrusion Detection System|4.1
IP|Internet Protocol|2.5
IPFIX|Internet Protocol Flow Information Export|4.8
IPS|Intrusion Prevention System|4.1
IPSec|Internet Protocol Security|*3.2
LAN|Local Area Network|*3.2
LDAP|Lightweight Directory Access Protocol|4.5
LLM|Large Language Model|2.4
LMS|Learning Management System|5.6
MDM|Mobile Device Management|4.1
MFA|Multifactor Authentication|2.5,4.5
MOA|Memorandum of Agreement|5.3
MOU|Memorandum of Understanding|5.3
MSA|Master Service Agreement|5.3
MTBF|Mean Time Between Failures|3.4
MTTR|Mean Time to Repair|3.4
NDA|Non-disclosure Agreement|5.3
NFC|Near-field Communication|2.3
NIC|Network Interface Card|*3.4
NIDS|Network-based Intrusion Detection System|4.1
NIPS|Network-based Intrusion Prevention System|4.1
NVD|National Vulnerability Database|*2.1
OAuth|Open Authorization|4.5
OCSP|Online Certificate Status Protocol|1.3
OS|Operating System|2.4,4.1
OT|Operational Technology|2.3,3.1
OTP|One-time Password|4.5
PDF|Portable Document Formats|2.3
PIR|Post-incident Reporting|4.7
PKI|Public Key Infrastructure|1.3
QR|Quick Response|2.3
RCS|Rich Communication Services|2.3
RF|Radio Frequency|2.3
RFC|Request for Comments|5.1
RFI|Request for Information|5.3
RFP|Request for Proposal|5.3
RFQ|Request for Quote|5.3
ROI|Return on Investment|5.3
RPO|Recovery Point Objective|3.4
RPS|Redundant Power Supply|3.4
RTF|Rich Text Format|2.3
RTO|Recovery Time Objective|3.4
SaaS|Software as a Service|2.3
SAML|Security Assertions Markup Language|4.5
SCAP|Security Content Automation Protocol|4.4
SELinux|Security-enhanced Linux|4.1
SFP|Small Form-factor Pluggable|*3.2
SIEM|Security Information and Event Management|4.4
SLE|Single Loss Expectancy|5.2
SMS|Short Message Service|2.3
SNMP|Simple Network Management Protocol|4.4
SOAR|Security Orchestration, Automation, and Response|*4.6
SOC|Security Operations Center|*4.4
SOP|Standard Operating Procedure|1.2,5.1
SOW|Statement of Work|5.3
SPF|Sender Policy Framework|4.1
SQL|Structured Query Language|*2.4
SSE|Security Service Edge|3.2
SSO|Single Sign-on|4.5
TLS|Transport Layer Security|*1.3
TOC|Time-of-check|2.4
TOU|Time-of-use|2.4
UPS|Uninterruptible Power Supply|3.4
USB|Universal Serial Bus|2.3
UTM|Unified Threat Management|4.1
VNC|Virtual Network Computing|2.3
VPN|Virtual Private Network|2.3,3.2
WAF|Web Application Firewall|4.1
WIPS|Wireless Intrusion Prevention System|4.1
XDR|Extended Detection and Response|4.1"""
# Extended: not on the 801 acronym list; standard expansions; objective tag = Claude's topic mapping.
EXT = """ACL|Access Control List|4.1
API|Application Programming Interface|2.4
ARP|Address Resolution Protocol|2.5
BIA|Business Impact Analysis|5.2
BCP|Business Continuity Plan|3.4,5.1
CA|Certificate Authority|1.3
CASB|Cloud Access Security Broker|3.2
CSRF|Cross-Site Request Forgery|2.4
DAC|Discretionary Access Control|4.5
DNSSEC|Domain Name System Security Extensions|4.1
DRP|Disaster Recovery Plan|3.4,5.1
EAP|Extensible Authentication Protocol|4.5
ECC|Elliptic Curve Cryptography|1.3
FDE|Full-Disk Encryption|1.3
FIM|File Integrity Monitoring|4.4
FTP|File Transfer Protocol|4.1
GDPR|General Data Protection Regulation|5.4
HA|High Availability|3.4
HMAC|Hash-based Message Authentication Code|1.3
HSM|Hardware Security Module|1.3
HTTP|Hypertext Transfer Protocol|4.1
HTTPS|Hypertext Transfer Protocol Secure|4.1
IAM|Identity and Access Management|4.5
ICS|Industrial Control System|3.1
IdP|Identity Provider|2.4
IoC|Indicator of Compromise|2.5
IoT|Internet of Things|2.3
IR|Incident Response|5.1
MSP|Managed Service Provider|2.3
MSSP|Managed Security Service Provider|5.3
NAC|Network Access Control|4.1
NAT|Network Address Translation|3.2
NGFW|Next-Generation Firewall|4.1
NIST|National Institute of Standards and Technology|5.1
NTP|Network Time Protocol|4.8
OSINT|Open-Source Intelligence|2.1
PAM|Privileged Access Management|4.5|Also: Pluggable Authentication Modules (Linux)
PCI DSS|Payment Card Industry Data Security Standard|5.4
PHI|Protected Health Information|3.3
PII|Personally Identifiable Information|3.3
RADIUS|Remote Authentication Dial-In User Service|4.5
RBAC|Role-Based Access Control|4.5|Also used for Rule-Based Access Control
RDP|Remote Desktop Protocol|2.3
AES|Advanced Encryption Standard|1.3
RSA|Rivest-Shamir-Adleman|1.3
SHA|Secure Hash Algorithm|1.3
SASE|Secure Access Service Edge|3.2
SCADA|Supervisory Control and Data Acquisition|3.1
SD-WAN|Software-Defined Wide Area Network|3.2
SDLC|Software Development Life Cycle|4.1
SDN|Software-Defined Networking|3.1
SFTP|SSH File Transfer Protocol|4.1
SLA|Service-Level Agreement|5.3
SMTP|Simple Mail Transfer Protocol|4.1
SSH|Secure Shell|4.1
STIX|Structured Threat Information Expression|2.1
TAXII|Trusted Automated Exchange of Intelligence Information|2.1
TACACS+|Terminal Access Controller Access-Control System Plus|4.5
TOTP|Time-based One-Time Password|4.5
HOTP|HMAC-based One-Time Password|4.5
TPM|Trusted Platform Module|1.3
TTP|Tactics, Techniques, and Procedures|2.1
UEBA|User and Entity Behavior Analytics|4.4
UEFI|Unified Extensible Firmware Interface|4.1
VDI|Virtual Desktop Infrastructure|3.1
VLAN|Virtual Local Area Network|3.2
VM|Virtual Machine|3.1
VPC|Virtual Private Cloud|3.1
WPA3|Wi-Fi Protected Access 3|4.1
XSS|Cross-Site Scripting|2.4
ZTNA|Zero Trust Network Access|3.2
SED|Self-Encrypting Drive|1.3
SBOM|Software Bill of Materials|2.3
SAST|Static Application Security Testing|4.1
DAST|Dynamic Application Security Testing|4.1
EOL|End of Life|2.4
RAT|Remote Access Trojan|2.5
JIT|Just-in-Time|4.5
FIDO|Fast Identity Online|4.5
IaaS|Infrastructure as a Service|3.1
PaaS|Platform as a Service|3.1
MDR|Managed Detection and Response|4.4
NDR|Network Detection and Response|4.4
OIDC|OpenID Connect|4.5
SCIM|System for Cross-domain Identity Management|4.5
PFS|Perfect Forward Secrecy|1.3
SIM|Subscriber Identity Module|2.3
HIPAA|Health Insurance Portability and Accountability Act|5.4
SOX|Sarbanes-Oxley Act|5.4
ISAC|Information Sharing and Analysis Center|2.1
KDC|Key Distribution Center|4.5
TGT|Ticket-Granting Ticket|4.5
DPO|Data Protection Officer|3.3
PEAP|Protected Extensible Authentication Protocol|4.5
SMB|Server Message Block|4.1
POP3|Post Office Protocol version 3|4.1
IMAP|Internet Message Access Protocol|4.1
ICMP|Internet Control Message Protocol|4.1
TCP|Transmission Control Protocol|4.1
UDP|User Datagram Protocol|4.1
CIS|Center for Internet Security|4.1
OWASP|Open Worldwide Application Security Project|2.4
ATT&CK|Adversarial Tactics, Techniques, and Common Knowledge|5.5
RCE|Remote Code Execution|2.4
SSRF|Server-Side Request Forgery|2.4
PSK|Pre-Shared Key|4.1
SAE|Simultaneous Authentication of Equals|4.1
SSL|Secure Sockets Layer|1.3"""
PDF_EXT = {"BIA","BCP","CA","DAC","DRP","FDE","HA","IdP","IoC","IoT","IR","MSP","PII","RBAC","RDP","SLA","ATT&CK","SAST","JIT","NAC"}
items=[]; seen=set(); exps=set()
def slug(a): return re.sub(r'[^a-z0-9]+','-',a.lower()).strip('-') or 'x'
for block,setname in ((OFF,"801"),(EXT,"ext")):
    for line in block.strip().splitlines():
        p=line.split("|"); a,x,o=p[0],p[1],p[2]; alt=p[3] if len(p)>3 else None
        mapped = "claude" if o.startswith("*") else "pdf"
        o=o.lstrip("*").split(",")
        if setname=="ext": mapped = "pdf" if a in PDF_EXT else "claude"
        for i in o: assert i in ids,(a,i)
        k=a.lower(); assert k not in seen, a; seen.add(k)
        assert x.lower() not in exps, x; exps.add(x.lower())
        it={"id":slug(a),"a":a,"x":x,"obj":o,"set":setname,"map":mapped}
        if alt: it["alt"]=alt
        items.append(it)
ids_ = [i["id"] for i in items]; assert len(ids_)==len(set(ids_)), "dup ids"
n801=sum(1 for i in items if i["set"]=="801"); assert n801==106, n801
pack={"id":"acronyms","version":"0.1.0","exam":"SY0-801","status":"v0 — 801 set verified vs CompTIA acronym list v2.0; extended set and objective tags marked map=claude need VP spot-check",
 "source":"801 set: CompTIA SY0-801 Acronym List (doc v2.0), wording as published. Extended set: standard expansions, not on the 801 list.",
 "counts":{"total":len(items),"801":n801,"ext":len(items)-n801},"items":items}
json.dump(objs,open(f"{out}/objectives.json","w"),indent=1)
json.dump(pack,open(f"{out}/acronyms.json","w"),indent=1,ensure_ascii=False)
print(pack["counts"]); 
from collections import Counter
c=Counter(o for i in items for o in i["obj"]); print(sorted(c.items(), key=lambda t:[int(x) for x in t[0].split('.')]))
print("objectives with 0 items:", sorted(ids-set(c)))

#!/usr/bin/env python3
"""Builds packs/mcq.json (SY0-801 multiple choice). All wording is original; every item names the public page that
was opened and checked on 2026-12-21. No exam dumps, no third-party prep material.
Usage: python tools/build_mcq.py packs
Item: Q(id, obj, scenario, question, right, why_right, [(wrong, why_wrong) x3], source_key)
"""
import json, sys, os
N = 'https://csrc.nist.gov/glossary/term/'
R = 'https://www.rfc-editor.org/info/rfc'
O = 'https://cheatsheetseries.owasp.org/cheatsheets/'
SRC = {
 'nonrep': ('NIST glossary: non-repudiation', N+'non_repudiation'),
 'comp': ('NIST glossary: compensating security control', N+'compensating_security_control'),
 'zt': ('NIST SP 800-207, Zero Trust Architecture', 'https://csrc.nist.gov/pubs/sp/800/207/final'),
 'lp': ('NIST glossary: least privilege', N+'least_privilege'),
 'did': ('NIST glossary: defense-in-depth', N+'defense_in_depth'),
 'sia': ('NIST glossary: security impact analysis', N+'security_impact_analysis'),
 'ccb': ('NIST glossary: configuration control board', N+'configuration_control_board'),
 'base': ('NIST glossary: baseline configuration', N+'baseline_configuration'),
 'iac': ('OWASP Infrastructure as Code Security Cheat Sheet', O+'Infrastructure_as_Code_Security_Cheat_Sheet.html'),
 'pwstore': ('OWASP Password Storage Cheat Sheet', O+'Password_Storage_Cheat_Sheet.html'),
 'sig': ('NIST glossary: digital signature', N+'digital_signature'),
 'ocsp': ('RFC 6960 (OCSP)', 'https://www.rfc-editor.org/rfc/rfc6960'),
 'csr': ('RFC 2986 (certification requests)', R+'2986/'),
 'wild': ('RFC 9525 (service identity in TLS)', R+'9525/'),
 'cve': ('NIST glossary: CVE', N+'common_vulnerabilities_and_exposures'),
 'like': ('NIST glossary: likelihood of occurrence', N+'likelihood_of_occurrence'),
 'ti': ('NIST glossary: threat intelligence', N+'threat_intelligence'),
 'apt': ('NIST glossary: advanced persistent threat', N+'advanced_persistent_threat'),
 'insider': ('CISA: Defining Insider Threats', 'https://www.cisa.gov/topics/physical-security/insider-threat-mitigation/defining-insider-threats'),
 'water': ('NIST glossary: watering hole attack', N+'watering_hole_attack'),
 'supply': ('NIST glossary: supply chain attack', N+'supply_chain_attack'),
 'lotl': ('CISA alert: living off the land', 'https://www.cisa.gov/news-events/alerts/2023/05/24/cisa-and-partners-release-cybersecurity-advisory-guidance-detailing-prc-state-sponsored-actors'),
 'zero': ('NIST glossary: zero-day attack', N+'zero_day_attack'),
 'misc': ('OWASP Top 10:2025 A02 Security Misconfiguration', 'https://top10.owasp.org/2025/A02_2025-Security_Misconfiguration/'),
 'secrets': ('OWASP Secrets Management Cheat Sheet', O+'Secrets_Management_Cheat_Sheet.html'),
 'bof': ('NIST glossary: buffer overflow', N+'buffer_overflow'),
 'spray': ('CISA alert: password spraying', 'https://www.cisa.gov/news-events/alerts/2019/08/08/acsc-releases-advisory-password-spraying-attacks'),
 'mfa': ('CISA: Implementing Phishing-Resistant MFA', 'https://www.cisa.gov/sites/default/files/publications/fact-sheet-implementing-phishing-resistant-mfa-508c.pdf'),
 'path': ('OWASP: Path Traversal', 'https://community.owasp.org/attacks/Path_Traversal'),
 'sqli': ('OWASP: SQL Injection', 'https://community.owasp.org/attacks/SQL_Injection'),
 'dns': ('RFC 5452 (DNS forgery resilience)', R+'5452/'),
 'bomb': ('NIST glossary: logic bomb', N+'logic_bomb'),
 'worm': ('NIST glossary: worm', N+'worm'),
 'rootkit': ('NIST glossary: rootkit', N+'rootkit'),
 'replay': ('NIST glossary: replay attack', N+'replay_attack'),
 'mitm': ('NIST glossary: man-in-the-middle attack', N+'man_in_the_middle_attack'),
 'trojan': ('NIST glossary: Trojan horse', N+'trojan_horse'),
 'llm01': ('OWASP LLM01:2026 Prompt Injection', 'https://genai.owasp.org/llm2026/llm012026-prompt-injection/'),
 'llm02': ('OWASP LLM02:2026 Sensitive Information Disclosure', 'https://genai.owasp.org/llm2026/llm022026-sensitive-information-disclosure/'),
 'llm05': ('OWASP LLM05:2026 Data and Model Poisoning', 'https://genai.owasp.org/llm2026/llm052026-data-and-model-poisoning/'),
 'llm07': ('OWASP LLM07:2026 Misinformation', 'https://genai.owasp.org/llm2026/llm072026-misinformation/'),
 'saas': ('NIST glossary: Software as a Service', N+'software_as_a_service'),
 'iaas': ('NIST glossary: Infrastructure as a Service', N+'infrastructure_as_a_service'),
 'comm': ('NIST glossary: community cloud', N+'community_cloud'),
 'hybrid': ('NIST glossary: hybrid cloud', N+'hybrid_cloud'),
 'air': ('NIST glossary: air gap', N+'air_gap'),
 'ot': ('NIST glossary: operational technology', N+'operational_technology'),
 'split': ('NIST glossary: split tunneling', N+'split_tunneling'),
 'comms': ('CISA: Hardening Guidance for Communications Infrastructure', 'https://www.cisa.gov/resources-tools/resources/enhanced-visibility-and-hardening-guidance-communications-infrastructure'),
 'fail': ('NIST glossary: fail secure', N+'fail_secure'),
 'dlp': ('NIST glossary: data loss prevention', N+'data_loss_prevention'),
 'deid': ('NIST glossary: de-identification', N+'de_identification'),
 'owner': ('NIST glossary: information owner', N+'information_owner'),
 'hash': ('NIST glossary: hash function', N+'hash_function'),
 'rpo': ('NIST glossary: recovery point objective', N+'recovery_point_objective'),
 'rto': ('NIST glossary: recovery time objective', N+'recovery_time_objective'),
 'hot': ('NIST glossary: hot site', N+'hot_site'),
 'cold': ('NIST glossary: cold site', N+'cold_site'),
 'failover': ('NIST glossary: failover', N+'failover'),
 'ransom': ('CISA: ransomware response checklist', 'https://www.cisa.gov/stopransomware/ive-been-hit-ransomware'),
 'spf': ('RFC 7208 (SPF)', R+'7208/'),
 'dkim': ('RFC 6376 (DKIM)', R+'6376/'),
 'dmarc': ('RFC 9989 (DMARC)', R+'9989/'),
 'sess': ('OWASP Session Management Cheat Sheet', O+'Session_Management_Cheat_Sheet.html'),
 'sqlprev': ('OWASP SQL Injection Prevention Cheat Sheet', O+'SQL_Injection_Prevention_Cheat_Sheet.html'),
 'honey': ('NIST glossary: honeypot', N+'honeypot'),
 'ips': ('NIST glossary: intrusion prevention system', N+'intrusion_prevention_system'),
 'sandbox': ('NIST glossary: sandbox', N+'sandbox'),
 'ce': ('NIST glossary: cryptographic erase', N+'cryptographic_erase'),
 'purge': ('NIST glossary: purge', N+'purge'),
 'fp': ('NIST glossary: false positive', N+'false_positive'),
 'sectxt': ('RFC 9116 (security.txt)', R+'9116/'),
 'patch': ('NIST glossary: patch management', N+'patch_management'),
 'sbom': ('NIST glossary: software bill of materials', N+'software_bill_of_materials'),
 'siem': ('NIST glossary: SIEM tool', N+'security_information_and_event_management_tool'),
 'syslog': ('RFC 5424 (syslog)', R+'5424/'),
 'scap': ('NIST glossary: SCAP', N+'security_content_automation_protocol'),
 'totp': ('RFC 6238 (TOTP)', R+'6238/'),
 'oauth': ('RFC 6749 (OAuth 2.0)', R+'6749/'),
 'saml': ('NIST glossary: SAML', N+'security_assertion_markup_language'),
 'mac': ('NIST glossary: mandatory access control', N+'mandatory_access_control'),
 'rbac': ('NIST glossary: role-based access control', N+'role_based_access_control'),
 '63b': ('NIST SP 800-63B-4', 'https://pages.nist.gov/800-63-4/sp800-63b.html'),
 'proof': ('NIST glossary: identity proofing', N+'identity_proofing'),
 'cicd': ('OWASP CI/CD Security Cheat Sheet', O+'CI_CD_Security_Cheat_Sheet.html'),
 'desired': ('NIST glossary: desired state', N+'desired_state'),
 'ttx': ('NIST glossary: tabletop exercise', N+'tabletop_exercise'),
 'vol': ('RFC 3227 (evidence collection)', 'https://www.rfc-editor.org/rfc/rfc3227.html'),
 'coc': ('NIST glossary: chain of custody', N+'chain_of_custody'),
 'wb': ('NIST glossary: write-blocker', N+'write_blocker'),
 'ipfix': ('RFC 7011 (IPFIX)', R+'7011/'),
 'bcp': ('NIST glossary: business continuity plan', N+'business_continuity_plan'),
 'drp': ('NIST glossary: disaster recovery plan', N+'disaster_recovery_plan'),
 'ale': ('NIST-hosted slides: ALE = ARO x SLE', 'https://www.nist.gov/system/files/documents/2017/01/19/d3_trk1_zhdanov_good_people_bad_decisions.pdf'),
 'resid': ('NIST glossary: residual risk', N+'residual_risk'),
 'reg': ('NIST glossary: risk register', N+'risk_register'),
 'bia': ('NIST glossary: business impact analysis', N+'business_impact_analysis'),
 'app': ('NIST glossary: risk appetite', N+'risk_appetite'),
 'sla': ('NIST glossary: service level agreement', N+'service_level_agreement'),
 'roe': ('NIST glossary: rules of engagement', N+'rules_of_engagement'),
 'attest': ('NIST glossary: attestation', N+'attestation'),
 'passive': ('NIST glossary: passive security testing', N+'passive_security_testing'),
 'black': ('NIST glossary: basic (black box) testing', N+'basic_testing'),
 'audit': ('NIST glossary: audit', N+'audit'),
 'rbt': ('NIST glossary: role-based training', N+'role_based_training'),
 'phish': ('CISA: Recognize and Report Phishing', 'https://www.cisa.gov/secure-our-world/recognize-and-report-phishing'),
}
ITEMS = []
def Q(i, obj, sc, q, right, why, wrong, src):
    ITEMS.append(dict(id=i, obj=obj, sc=bool(sc), q=q, right=right, why=why, wrong=[dict(t=t, why=w) for t, w in wrong], src=dict(name=SRC[src][0], url=SRC[src][1])))

# ---- 1.0 General Security Concepts (16) ----
Q('nonrep','1.1',1,"A supplier claims it never approved a purchase order that arrived with its digital signature. Which security property lets the buyer prove otherwise to a third party?",
  "Non-repudiation","It protects against someone falsely denying an action, and a signature lets a third party confirm who did it.",
  [("Confidentiality","Keeps the order secret. It says nothing about who approved it."),("Availability","Keeps the system reachable. It doesn't tie an action to a person."),("Authorization","Decides what someone may do. It isn't proof that they did it.")],'nonrep')
Q('comp','1.1',1,"A lab instrument can't run the endpoint agent that policy requires. The team puts it on an isolated VLAN with strict filtering that gives comparable protection. What type of control is the VLAN?",
  "Compensating","It stands in for the required control and provides equivalent or comparable protection.",
  [("Directive","A directive control tells people what to do, such as a policy. The VLAN is not an instruction."),("Detective","A detective control finds events. The isolation limits exposure instead of reporting on it."),("Corrective","A corrective control repairs things after an incident. Nothing has happened yet.")],'comp')
Q('zt','1.1',1,"An app grants full access to any laptop plugged into the office network. A zero trust review flags it. What is the core problem?",
  "It trusts devices because of their network location","Zero trust gives no implicit trust based on physical or network location; user and device are checked before each session.",
  [("It allows company-owned laptops to connect","Ownership isn't the flaw. Zero trust checks every device, company-owned or personal."),("It uses a wired network instead of Wi-Fi","The medium doesn't matter. The missing check does."),("It has no perimeter firewall in front of the office","A stronger perimeter would keep the same location-based trust.")],'zt')
Q('lp','1.1',1,"A help desk tech only resets passwords but holds full domain admin rights. Which principle is being violated?",
  "Least privilege","Each person or process should get only the access needed for its assigned tasks.",
  [("Defense in depth","That is about layering several controls, not sizing one person's rights."),("Non-repudiation","That is about proving who did something."),("High availability","That is about keeping services running.")],'lp')
Q('did','1.1',1,"A phishing email gets past the mail filter, but the endpoint agent blocks the payload and network rules stop the callback. Which concept does this show?",
  "Defense in depth","Controls are layered so an attack missed by one is caught by another.",
  [("Single point of failure","The opposite: one control failed and the others still held."),("Separation of duties","That splits a sensitive task between people. No task was split here."),("Fail-open design","Nothing defaulted to allowing traffic when a control failed.")],'did')
Q('sia','1.2',1,"Before moving a payment server to a new OS version, qualified staff review how the change could affect the system's security. What are they performing?",
  "Security impact analysis","It is the review of how a change to a system affects its security.",
  [("Penetration test","A pen test attacks a system to find exploitable holes. This is a review of a planned change."),("Root cause analysis","That looks back at why an incident happened."),("Business impact analysis","That studies what a disruption does to operations, not what a change does to security.")],'sia')
Q('ccb','1.2',0,"Which group reviews and approves proposed changes to a system throughout its life cycle?",
  "Change (configuration) control board","A chartered group of qualified people that controls and approves changes.",
  [("Computer incident response team","It handles incidents, not routine change approval."),("Audit committee","It oversees audits. It doesn't approve individual system changes."),("Red team","It simulates attackers.")],'ccb')
Q('base','1.2',1,"An engineer wants to edit the approved build settings used for every new web server. The settings are a formally agreed baseline. What must happen first?",
  "The edit goes through change control","A baseline configuration is formally agreed and can be changed only through change control procedures.",
  [("The engineer edits it and tells the team afterward","That bypasses the approval that makes it a baseline."),("Every existing server is rebuilt first","Rebuilds may follow, but approval of the change comes first."),("The baseline is deleted and rewritten","The baseline is updated under control. It is not thrown away.")],'base')
Q('revert','1.2',1,"A firewall rule set is deployed from code kept in Git. A change breaks logins, and the team wants a fast, known-good way back. Which practice makes that possible?",
  "Version control of the configuration","Tracking every infrastructure change lets the team revert to an earlier version.",
  [("Static code analysis","It finds risky settings before release. It doesn't restore the old version."),("Asset tagging","It helps identify resources. It doesn't roll them back."),("Full disk encryption","It protects data at rest and has no rollback role.")],'iac')
Q('salt','1.3',1,"Two users picked the same password, yet the stored hashes are different. What caused that?",
  "A unique salt was added to each password","A different random salt per user makes identical passwords hash differently and defeats precomputed tables.",
  [("The hashes were encrypted with TLS","TLS protects data in transit. It doesn't change stored hashes."),("The hash function produced a collision","A collision is two different inputs giving the same output, the reverse of this."),("Key escrow was enabled","Escrow stores keys for later recovery. It isn't part of password hashing.")],'pwstore')
Q('slowhash','1.3',1,"A developer plans to store passwords as plain SHA-256 hashes. What is the main objection?",
  "It is too fast, so attackers can test huge numbers of guesses","Password storage calls for slow algorithms such as Argon2id, bcrypt or PBKDF2.",
  [("SHA-256 can be decrypted with the public key","Hashes have no key and aren't decrypted."),("SHA-256 output is too short to store","The length is fine. Speed is the problem."),("It needs a certificate authority","Hashing doesn't involve certificates.")],'pwstore')
Q('sigconf','1.3',1,"A manager digitally signs a report and emails it unencrypted. Someone who intercepts the email can still do what?",
  "Read the report","A digital signature gives authenticity, integrity and non-repudiation, but not confidentiality.",
  [("Change the report without detection","Any change makes the signature check fail."),("Sign new reports as the manager","That needs the manager's private key, which isn't in the email."),("Recover the manager's private key","The signature doesn't reveal the key that made it.")],'sig')
Q('sigkey','1.3',0,"Which key does the recipient use to verify a digital signature?",
  "The signer's public key","The private key signs the data and the matching public key verifies it.",
  [("The signer's private key","Only the signer holds it, and it creates the signature."),("The recipient's private key","That is used to decrypt data sent to the recipient, not to check someone else's signature."),("A shared symmetric key","Digital signatures use an asymmetric key pair.")],'sig')
Q('ocsp','1.3',1,"A client needs the current status of one certificate and doesn't want to download a revocation list. Which protocol fits?",
  "OCSP","It returns a certificate's status (good, revoked or unknown) without needing a CRL.",
  [("CSR","A signing request asks a CA to issue a certificate. It doesn't check status."),("LDAP","It is a directory lookup protocol, not a certificate status check."),("SCAP","It standardizes vulnerability and configuration data.")],'ocsp')
Q('csr','1.3',1,"An admin generates a CSR for a new web server. What does the CSR contain?",
  "The server's name and public key, signed with its private key","The signature proves the requester holds the matching private key.",
  [("The server's private key, for the CA to store","The private key stays with the requester. Sending it would defeat the purpose."),("The CA's root certificate","The CA already has its own root. It isn't part of the request."),("A list of revoked certificates","That is a CRL.")],'csr')
Q('wild','1.3',1,"A company installs a certificate for *.example.com. Which hostname does it cover?",
  "shop.example.com","The wildcard matches exactly one label in the left-most position.",
  [("eu.shop.example.com","That needs two labels in front of example.com. The wildcard matches only one."),("shop.example.net","That is a different domain."),("example.com.shop.org","This name belongs to shop.org, not example.com.")],'wild')

# ---- 2.0 Threats, Vulnerabilities, and Attacks (24 + extras) ----
Q('cve','2.1',1,"Two scanners report the same flaw under different product names. Which identifier lets the team confirm it is one publicly known vulnerability?",
  "CVE ID","CVE lists publicly known vulnerabilities, each with its own ID, description and reference.",
  [("CVSS score","A score rates severity. Many flaws share the same score."),("SHA-256 hash","A hash identifies a file, not a vulnerability."),("Asset tag","A tag identifies a device.")],'cve')
Q('likelihood','2.1',1,"During triage, a team estimates how probable it is that a given threat can exploit a given vulnerability. What are they rating?",
  "Likelihood","It is the weighted estimate of how probable it is that a threat exploits a vulnerability.",
  [("Impact","Impact is how much harm results if it happens."),("Residual risk","That is what remains after controls are applied."),("Risk appetite","That is how much risk leadership is willing to accept.")],'like')
Q('threatintel','2.1',1,"A feed delivers thousands of raw suspicious IP addresses. An analyst enriches them with context so leaders can decide what to block. What has the analyst produced?",
  "Threat intelligence","It is threat information that has been analyzed or enriched to give context for decisions.",
  [("A vulnerability scan","A scan checks your own systems for weaknesses."),("A risk register","That is a central record of risks, not enriched attacker data."),("An audit trail","That is a record of system activity.")],'ti')
Q('apt','2.2',1,"An intruder has kept quiet access for eleven months, adapts whenever defenders react, and slowly removes research data. Which threat actor fits best?",
  "Advanced persistent threat","It has strong expertise and resources, pursues its goal over a long period and adapts to defenders.",
  [("Unskilled attacker","This actor shows patience and skill that ready-made tools don't provide."),("Accidental insider","The data theft is deliberate and sustained."),("Hacktivist","That actor usually wants public attention for a cause. This one is hiding.")],'apt')
Q('negligent','2.2',1,"An employee knows the policy but keeps dismissing update prompts and holds the badge door open for strangers. How does CISA classify this insider?",
  "Negligent","A negligent insider knows the policies and ignores them, which creates risk through carelessness.",
  [("Accidental","That covers honest mistakes, such as mistyping an email address."),("Malicious","There is no intent to harm the organization."),("Collusive","That involves working with an outside attacker.")],'insider')
Q('collusive','2.2',1,"A criminal group pays a bank teller to copy customer records for it. Which insider threat category is this?",
  "Collusive","An insider works with an external actor to compromise the organization.",
  [("Negligent","The teller is acting on purpose, not being careless."),("Accidental","Nothing here is a mistake."),("Third-party","That describes contractors or vendors with some access. The teller is an employee.")],'insider')
Q('watering','2.3',1,"Attackers infect a trade association website because engineers at the target company read it daily. What is this vector called?",
  "Watering hole","The attacker compromises a site the target group already visits, then waits for them.",
  [("Whaling","That is phishing aimed at senior leaders."),("Smishing","That is phishing by text message."),("Typosquatting","That uses a look-alike domain. This is the real site, compromised.")],'water')
Q('supply','2.3',1,"Attackers breach a small software vendor and use its trusted update to reach the vendor's customers. What type of attack hit the customers?",
  "Supply chain attack","The adversary exploits weaknesses in the network that supplies the target's products or services.",
  [("Brute-force attack","No credentials were guessed against the customers."),("On-path attack","That intercepts traffic between two parties. Here the source itself was compromised."),("Tailgating","That is following someone through a secured door.")],'supply')
Q('lotl','2.3',1,"An intruder uses only PowerShell and other tools already on the server. The endpoint agent, tuned to flag newly installed programs, stays quiet. Which technique is this?",
  "Living off the land","Built-in admin tools blend in with normal activity and avoid alerts on new third-party software.",
  [("Watering hole","That is about infecting a site the victims visit."),("Rogue access point","That is unauthorized wireless hardware."),("Credential stuffing","That replays stolen username and password pairs at login pages.")],'lotl')
Q('zeroday','2.4',1,"Attackers use a browser flaw that nobody, including the vendor, knew about. What kind of attack is this?",
  "Zero-day","It exploits a previously unknown vulnerability.",
  [("Downgrade","That forces a weaker protocol version."),("Race condition","That abuses timing between a check and its use. Nothing here describes timing."),("Shadow IT","That is technology used without approval.")],'zero')
Q('bucket','2.4',1,"Customer files leak because a cloud storage service was left with its default, internet-open sharing setting. What is the root weakness?",
  "Security misconfiguration","Insecure defaults and improperly set cloud permissions are classic misconfiguration.",
  [("Zero-day vulnerability","No unknown flaw was used. The setting was simply left open."),("Buffer overflow","That is a memory-handling flaw in code."),("Cryptographic downgrade","No protocol or cipher was weakened.")],'misc')
Q('hardcoded','2.4',1,"A scan finds a live database password written in source code that several contractors can read. What should happen first?",
  "Revoke and rotate the password","An exposed secret should be revoked and replaced right away, then removed from code.",
  [("Delete the line and leave the password unchanged","The old password still works and may already be copied."),("Rename the variable so it is harder to find","Hiding it doesn't change that it is exposed."),("Wait for the next scheduled rotation","Rotation should happen immediately when compromise is suspected.")],'secrets')
Q('overflow','2.4',1,"A service crashes when a field receives far more data than the memory set aside for it, and nearby data is overwritten. Which vulnerability is this?",
  "Buffer overflow","Input exceeds the space allocated and overwrites other data, which can crash a system or run attacker code.",
  [("SQL injection","That changes a database query. It doesn't overwrite memory."),("Directory traversal","That reaches files outside the intended folder."),("Cross-site scripting","That runs script in a visitor's browser.")],'bof')
Q('spray','2.5',1,"Logs show one failed login on each of 900 accounts, all with the same password. An hour later the pattern repeats with a second password. No account locked. What is happening?",
  "Password spraying","One password is tried across many accounts, which avoids frequent lockouts.",
  [("Traditional brute force on one account","That sends many guesses at one account and would trigger lockout."),("Rainbow table attack","That is run offline against stolen hashes, not against a login page."),("Session hijacking","That steals an active session instead of guessing passwords.")],'spray')
Q('pushbomb','2.5',1,"At 2 AM a user gets 40 MFA prompts and finally taps Accept to make them stop. Which attack worked?",
  "Push bombing (MFA fatigue)","The attacker floods the user with push requests until one is accepted.",
  [("SIM swap","That moves the victim's phone number to another SIM."),("SS7 exploitation","That intercepts codes through the phone network."),("Shoulder surfing","That is watching someone enter a secret.")],'mfa')
Q('traversal','2.5',1,"A web log shows: GET /download?file=..%2f..%2f..%2fetc%2fpasswd. What does it indicate?",
  "Directory traversal attempt","The encoded ../ sequences try to reach files outside the web root.",
  [("SQL injection attempt","There is no SQL syntax, only a file path."),("DNS cache poisoning","That targets a DNS resolver, not a web parameter."),("Password spraying","No logins are involved.")],'path')
Q('dnspoison','2.5',1,"Users type the correct bank address but land on a fake site. The company's DNS resolver holds a forged record. Which attack is this?",
  "DNS cache poisoning","A forged answer was accepted and cached, so the resolver sends clients to the wrong server.",
  [("Typosquatting","That relies on users mistyping. They typed the right address."),("Domain hijacking","That takes over the real domain's registration. Here only the resolver's cached record is false."),("Quishing","That is phishing through a QR code.")],'dns')
Q('logicbomb','2.5',1,"Code planted by a former admin wipes a file share on the first payday after his account is disabled. What type of malware is it?",
  "Logic bomb","It stays dormant until set conditions are met, then runs its harmful function.",
  [("Worm","A worm spreads by copying itself to other systems."),("Spyware","Spyware secretly gathers information."),("Adware","Adware pushes advertising.")],'bomb')
Q('worm','2.5',1,"Malware appears on 300 hosts within minutes. No one opened a file or clicked anything. Which type best fits?",
  "Worm","It replicates across a network by itself, without a host program or user action.",
  [("Trojan","A Trojan poses as something useful and relies on being run."),("Logic bomb","That waits for a condition. It isn't defined by spreading."),("Keylogger","That records keystrokes on a machine.")],'worm')
Q('replay','2.5',1,"An attacker records a valid login exchange and sends the same messages again later to get in as that user. Which attack is this?",
  "Replay","Captured messages are resent to impersonate the legitimate user.",
  [("Buffer overflow","That overruns memory with oversized input."),("Password spraying","That guesses passwords. Here nothing is guessed."),("Privilege escalation","That raises rights after access. This gains the access.")],'replay')
Q('onpath','2.5',1,"On a public network, a device sits between a customer and a web store, reading and altering what passes in both directions. Which attack is this?",
  "On-path (man-in-the-middle)","The attacker is positioned between two parties to intercept or alter their data.",
  [("Denial of service","The traffic still flows. Availability isn't the target."),("Vishing","That is phishing by voice call."),("Privilege escalation","That is gaining higher rights on a system.")],'mitm')
Q('indirectpi','2.6',1,"An AI assistant summarizes a web page that contains hidden text telling it to email the user's files to a stranger, and it tries to comply. What is this called?",
  "Indirect prompt injection","The instructions came from outside content the model read, not from the user.",
  [("Data poisoning","That corrupts training data or the model. Here the model was manipulated at run time."),("Hallucination","The model isn't inventing facts. It is following planted instructions."),("Model bias","Bias is skewed output, not a hijacked action.")],'llm01')
Q('piapproval','2.6',1,"An AI agent can read inbound email and send payments. Which control best limits the damage if an email carries hidden instructions?",
  "Require human approval before each payment","Explicit confirmation is advised for privileged or irreversible actions, since no filter catches every injection.",
  [("Tell the model in its prompt to ignore bad emails","Prompt wording is only a partial control and can be overridden."),("Give the agent admin rights so it can check more","More privilege raises the damage. Least privilege is the advice."),("Turn off logging to reduce noise","That removes the evidence without reducing the risk.")],'llm01')
Q('poison','2.6',1,"A model behaves normally in every test but gives an attacker's chosen answer whenever a rare phrase appears. What most likely happened?",
  "Its training data was poisoned with a backdoor","A backdoor stays dormant until its trigger appears, so standard tests can miss it.",
  [("It ran out of memory","That causes errors or slowdowns, not a specific planted answer."),("A user exceeded the rate limit","Rate limits block requests. They don't change answers."),("Its output was encrypted","Encryption doesn't alter how a model decides.")],'llm05')
Q('halluc','2.6',1,"A legal team files a brief citing court cases that an AI chatbot made up. Which safeguard addresses this most directly?",
  "Have a person check each citation against an official source","False but confident output does harm when it is trusted and acted on without verification.",
  [("Ask the chatbot to confirm that each case is real","Model confidence isn't a reliable check. It can repeat the error."),("Filter uploaded files for hidden instructions","That counters prompt injection. Here the model invented facts by itself."),("Limit how many prompts each user can send","That controls usage and cost, not accuracy.")],'llm07')

# ---- 3.0 Security Architecture (19 + extra) ----
Q('saas','3.1',1,"A company moves email to a SaaS provider. Who patches the operating systems the email service runs on?",
  "The SaaS provider","In SaaS the customer doesn't manage the servers, operating systems, storage or network underneath.",
  [("The company's desktop team","They have no access to the provider's servers."),("The company's users","Users only use the application through a client or browser."),("The internet service provider","It carries traffic and has no role in the application stack.")],'saas')
Q('iaas','3.1',1,"A team rents virtual machines from an IaaS provider and installs Linux on them. Who is responsible for patching that Linux?",
  "The team that rents the machines","In IaaS the customer controls the operating systems, storage and deployed applications.",
  [("The cloud provider","It runs the underlying infrastructure, not the customer's operating systems."),("The Linux Foundation","Publishing software isn't the same as patching your servers."),("No one, because cloud images can't be changed","Customers can deploy and run any software, so patching is possible and needed.")],'iaas')
Q('community','3.1',1,"Five hospitals with the same compliance needs share a cloud built only for them. Which deployment model is it?",
  "Community","It is for the exclusive use of organizations with shared concerns, such as compliance.",
  [("Public","A public cloud is open to general customers."),("Private","A private cloud serves a single organization."),("Hybrid","That joins two or more separate clouds.")],'comm')
Q('hybrid','3.1',1,"A retailer runs its store in a private cloud and bursts into a public cloud on holidays. The two are linked so workloads can move. Which model is this?",
  "Hybrid","Two or more distinct clouds stay separate but are linked so data and applications can move.",
  [("Community","That is one cloud shared by organizations with common concerns."),("Air-gapped","An air gap means no direct connection. These are linked."),("On-premises only","Part of the workload runs in a public cloud.")],'hybrid')
Q('airgap','3.1',1,"A plant's safety controller has no network link to any other system. Updates are carried in by hand on inspected media. What describes this design?",
  "Air gap","The systems aren't physically connected, and data crosses only manually under human control.",
  [("Split tunneling","That is a VPN routing choice and needs a network connection."),("Logical segmentation","A VLAN still shares physical connections. Here there are none."),("Load balancing","That spreads traffic across servers.")],'air')
Q('ot','3.1',0,"Which system is an example of operational technology (OT)?",
  "A controller that opens and closes a water valve","OT monitors or controls physical devices and processes.",
  [("A payroll database","That is IT: it handles business data."),("A cloud email service","It moves information and has no direct physical effect."),("A code repository","It stores software, not control of a physical process.")],'ot')
Q('immutable','3.1',1,"A team never edits running servers. To change one, it builds a new set from updated code and retires the old set. What is this approach called?",
  "Immutable infrastructure","Components are built to an exact spec, and any change means provisioning a new set.",
  [("Shadow IT","That is unapproved technology."),("Community cloud","That is a deployment model, not a change method."),("Security through obscurity","Nothing is being hidden.")],'iac')
Q('ztsession','3.2',1,"Under zero trust architecture, when should a user and device be authenticated and authorized?",
  "Before a session to a resource is established","SP 800-207 treats both checks as steps performed before access to an enterprise resource.",
  [("Once, when the device is purchased","Trust isn't granted by ownership."),("Only when connecting from outside the office","Location doesn't earn trust, inside or outside."),("After the session ends, during log review","By then the access has already happened.")],'zt')
Q('split','3.2',1,"Remote staff reach company apps through the VPN, while their other web traffic goes straight to the internet. Security worries it can't see that traffic. What is configured?",
  "Split tunneling","Only organization traffic uses the tunnel; everything else goes out through the user's own gateway.",
  [("Full tunneling","That would send all traffic through the company, which would solve the visibility worry."),("Port mirroring","That copies traffic to a monitoring port."),("Air gapping","That removes connections. These users are online.")],'split')
Q('oob','3.2',1,"During an attack on the production network, admins still need a safe path to their routers. Which design gives them one?",
  "An out-of-band management network","Device management runs on a network physically separate from the production data network.",
  [("Telnet open to the internet","Telnet should be disabled, and exposing it helps attackers."),("A shared admin password on production","That still depends on the network under attack and weakens accountability."),("Split tunneling for all users","That is a VPN routing choice and gives no separate path to devices.")],'comms')
Q('failsecure','3.2',1,"A firewall is set so that if its software crashes, it blocks all traffic instead of passing it uninspected. Which failure mode is this?",
  "Fail secure (fail closed)","When a failure occurs, the system stays in a secure state.",
  [("Fail open","That would pass traffic uninspected during the crash."),("Failover","That switches to a standby system. No standby is described."),("Hot site","That is an alternate facility.")],'fail')
Q('dlpstates','3.3',1,"A user has a customer list open in a spreadsheet and tries to copy rows to the clipboard. The DLP agent on her laptop blocks the copy. Which data state is it protecting?",
  "Data in use","DLP covers data in use by watching endpoint actions, such as copying from an open file.",
  [("Data at rest","That is data sitting in storage. Here the file is open and being worked on."),("Data in transit","That is data moving over a network. Nothing was being sent."),("Archived data","That is data kept in long-term storage.")],'dlp')
Q('deid','3.3',1,"A clinic shares visit records with researchers after removing the link between the records and the patients. Which technique is this?",
  "De-identification","It removes the association between identifying data and the data subject.",
  [("Encryption","That scrambles data, and anyone with the key gets the identities back."),("Geofencing","That restricts by location."),("Load balancing","That spreads traffic and has nothing to do with privacy.")],'deid')
Q('owner','3.3',1,"Who has the authority to set the rules for how a data set is collected, shared and disposed of?",
  "The data (information) owner","The owner has authority over the information and sets the controls for its handling.",
  [("The backup operator","That role runs a task under the owner's rules."),("Any user with read access","Access doesn't bring authority over the data."),("The network administrator","That role runs infrastructure and doesn't decide data policy.")],'owner')
Q('hash','3.3',1,"After a download, you compare its hash with the one on the vendor's site and they match. What did you check?",
  "Integrity","It is infeasible to find a different file with the same hash, so a match means the file is unchanged.",
  [("Confidentiality","A hash doesn't hide the file's contents."),("Availability","A match says nothing about uptime."),("Authorization","It doesn't show who may use the file.")],'hash')
Q('rpo','3.4',1,"A shop can afford to lose at most one hour of orders, so it backs up hourly. Which metric is it meeting?",
  "Recovery point objective (RPO)","RPO is the point in time to which data must be recovered after an outage.",
  [("Recovery time objective (RTO)","That is how long recovery may take, not how much data may be lost."),("Mean time between failures (MTBF)","That measures reliability between breakdowns."),("Mean time to repair (MTTR)","That measures how long repairs take.")],'rpo')
Q('rto','3.4',1,"Leadership says the booking system must be running again within four hours of an outage or the business is harmed. What have they set?",
  "Recovery time objective (RTO)","RTO is the longest a system can stay in recovery before the mission is harmed.",
  [("Recovery point objective (RPO)","That limits data loss, measured back in time."),("Annualized rate of occurrence (ARO)","That is how often an event is expected each year."),("Mean time between failures (MTBF)","That measures reliability between breakdowns.")],'rto')
Q('hot','3.4',1,"A trading firm must resume within minutes if its data center is lost, and it accepts the high cost. Which site should it choose?",
  "Hot site","It is a fully operational offsite facility, already equipped with hardware and software.",
  [("Warm site","It is only partly equipped, so more setup is needed."),("Cold site","It has power and space but no computers installed."),("Mutual aid agreement","Another firm's space may not be free or equipped when you need it.")],'hot')
Q('cold','3.4',1,"A company leases an empty room with power and cooling. After a disaster it would ship in servers. What is this?",
  "Cold site","It has the electrical and physical setup but no computer equipment installed.",
  [("Hot site","That is fully equipped and ready to run."),("Warm site","That already has some systems and telecom equipment in place."),("Clustered site","A cluster needs running servers. This room has none.")],'cold')
Q('failover','3.4',1,"The main database server dies and a standby takes over by itself within seconds. What is this called?",
  "Failover","It is the automatic switch to a standby system when the active one fails.",
  [("Tabletop exercise","That is a discussion of a plan."),("Backout plan","That undoes a failed change and is run by people."),("Cold site recovery","That needs equipment brought in and takes far longer.")],'failover')

# ---- 4.0 Security Operations (27 + extras) ----
Q('spf','4.1',1,"Spammers send mail that uses your domain in the MAIL FROM address. Which DNS record lists the servers allowed to send for your domain?",
  "SPF","An SPF TXT record names the hosts authorized to use the domain, and receivers check it.",
  [("DKIM","DKIM publishes a public key for signature checks. It doesn't list servers."),("MX","An MX record says where to deliver incoming mail."),("BIMI","BIMI is about showing a brand logo.")],'spf')
Q('dkim','4.1',1,"A receiving server fetches a public key from the sender's DNS to check a signature on the email. Which control is in use?",
  "DKIM","The sending domain signs the message, and the public key is published in DNS.",
  [("SPF","SPF checks the sending host against a list. It has no signature."),("TLS","TLS encrypts the connection between servers."),("S/MIME","S/MIME signs with a person's certificate, not a key looked up in the domain's DNS.")],'dkim')
Q('dmarc','4.1',1,"A company already publishes SPF and DKIM. It now wants receivers to refuse mail when neither one passes in line with the visible From domain. What should it publish?",
  "A DMARC record with p=reject","DMARC ties SPF or DKIM results to the From domain and states how failures should be treated.",
  [("A DMARC record with p=none","That states no handling preference, so failures may still be delivered."),("An SPF record ending in -all","SPF alone doesn't check the visible From domain."),("A longer DKIM key","That strengthens signatures but sets no policy for failures.")],'dmarc')
Q('httponly','4.1',1,"A site has a cross-site scripting flaw. Which cookie setting stops the injected script from reading the session cookie?",
  "HttpOnly","It stops scripts from reading the cookie through document.cookie.",
  [("Secure","That only limits the cookie to HTTPS connections."),("SameSite","That limits sending the cookie on cross-site requests. It helps against CSRF."),("Expires","That sets how long the cookie lasts.")],'sess')
Q('paramq','4.1',1,"A login form is open to SQL injection. Which fix does OWASP recommend as the primary defense?",
  "Parameterized queries","The query structure is defined separately, so user input is only ever treated as data.",
  [("Blocking the apostrophe character","Filters are easy to miss with and also break valid names."),("Hiding database error messages","That slows an attacker but leaves the flaw."),("Requiring longer passwords","The attacker is changing the query, not guessing passwords.")],'sqlprev')
Q('ips','4.1',1,"Management wants a network tool that stops an attack in progress, not one that only raises an alert. Which should be deployed?",
  "Intrusion prevention system (IPS)","It detects hostile activity and also tries to block it before it reaches the target.",
  [("Intrusion detection system (IDS)","It detects and alerts, but doesn't block."),("Packet analyzer","It captures traffic for people to study."),("SIEM","It gathers and presents security data from many systems.")],'ips')
Q('cryptoerase','4.2',1,"A self-encrypting drive is being retired. The team sanitizes its encryption key so the data on it can't be recovered. What is this method called?",
  "Cryptographic erase","Sanitizing the key makes recovering the decrypted data infeasible.",
  [("Degaussing","That uses a magnetic field on magnetic media."),("Quick format","That mostly resets the file index and leaves data recoverable."),("Shredding","That physically destroys the drive.")],'ce')
Q('purge','4.2',1,"Disks will leave the company for resale. Policy says their old data must be infeasible to recover even with state-of-the-art lab techniques, and the disks must still work. Which NIST sanitization method fits?",
  "Purge","Purge makes recovery infeasible even with state-of-the-art laboratory techniques.",
  [("Clear","Clear guards against simple recovery tools, not advanced lab techniques."),("Destroy","That also stops recovery, but the disks couldn't be used again."),("Reformat","That isn't a NIST sanitization method and can leave data recoverable.")],'purge')
Q('falsepos','4.3',1,"A scanner reports a missing patch, but the admin proves the patch is installed and working. What is the finding?",
  "False positive","The tool wrongly says a vulnerability is present.",
  [("False negative","That is a real problem the tool failed to report."),("True positive","That would be a correct finding."),("Zero-day","That is an unknown flaw. This one is known and already fixed.")],'fp')
Q('sectxt','4.3',1,"A researcher finds a bug on your site and can't tell whom to contact. Which file, published at a standard web address, solves this?",
  "security.txt","It publishes how to report security issues, at /.well-known/security.txt.",
  [("robots.txt","That gives instructions to web crawlers."),("hosts","That maps names to addresses on one computer."),("sitemap.xml","That lists pages for search engines.")],'sectxt')
Q('sbom','4.3',1,"A flaw is announced in an open-source library. Which document quickly shows whether a purchased application includes it?",
  "Software bill of materials (SBOM)","It lists the components used to build the software.",
  [("Service level agreement","That sets service expectations."),("Statement of work","That describes tasks and deliverables."),("Acceptable use policy","That sets rules for users.")],'sbom')
Q('siem','4.4',1,"Analysts want data from firewalls, servers and endpoints gathered in one place and shown as actionable information. Which tool fits?",
  "SIEM","It collects security data from many system components and presents it through a single interface.",
  [("Password manager","That stores credentials."),("Vulnerability scanner","That looks for weaknesses. It doesn't gather event data from everything."),("Load balancer","That spreads traffic across servers.")],'siem')
Q('syslog','4.4',1,"Four syslog messages arrive with severities 0, 3, 5 and 7. Which one needs attention first?",
  "Severity 0","Lower numbers are more severe. 0 is Emergency: the system is unusable.",
  [("Severity 7","That is Debug, the least severe."),("Severity 5","That is Notice: normal but significant."),("Severity 3","That is Error. It matters, but Emergency comes first.")],'syslog')
Q('snmpv3','4.4',1,"An audit finds switches monitored with SNMPv2c. What should replace it?",
  "SNMPv3 with authentication and encryption","CISA advises using only SNMPv3 with both, and disabling v1 and v2c.",
  [("SNMPv1 with a longer community string","v1 is older and should be disabled."),("Telnet polling","Telnet should be disabled too."),("SNMPv2c on a different port","Moving the port adds no authentication or encryption.")],'comms')
Q('phishres','4.5',1,"Admins keep typing one-time codes into fake login pages. Which MFA method is resistant to this kind of phishing?",
  "FIDO/WebAuthn security key","CISA lists FIDO/WebAuthn and PKI-based MFA as the phishing-resistant forms.",
  [("SMS code","Among the weakest options, and it can be phished or intercepted."),("Authenticator app code","A typed code can be entered into a fake page."),("Push prompt with number matching","It resists push bombing but can still be phished.")],'mfa')
Q('totp','4.5',1,"An authenticator app shows codes that change every 30 seconds, but one user's codes are always rejected. The phone's clock is ten minutes off. Why does that matter?",
  "The codes are computed from a shared secret and the current time","If the clocks disagree too much, the app and the server compute different codes.",
  [("The codes are sent by text and arrive late","TOTP codes are generated on the device. Nothing is sent."),("The codes are encrypted with the user's password","The password isn't part of the calculation."),("The server picks random codes and emails them","The server computes the same value on its own.")],'totp')
Q('oauth','4.5',1,"A photo-printing site wants to read a user's cloud album without ever seeing the user's cloud password. Which standard is built for this?",
  "OAuth 2.0","It gives a third-party app limited access through a token instead of the user's password.",
  [("RADIUS","That handles network access logins."),("LDAP","That queries a directory."),("SNMP","That monitors network devices.")],'oauth')
Q('saml','4.5',1,"Employees sign in once at their company, and partner websites accept XML statements about who they are. Which standard is in use?",
  "SAML","It exchanges authentication and authorization information as XML assertions.",
  [("TOTP","That creates time-based codes."),("Syslog","That carries log messages."),("IPsec","That protects network packets.")],'saml')
Q('mac','4.5',1,"On a government system, access depends on document labels and user clearances, and even file creators can't change it. Which model is this?",
  "Mandatory access control","A central authority sets the policy from labels and clearances, and users can't change it.",
  [("Discretionary access control","There, the owner decides who gets access."),("Role-based access control","That grants rights by job role, not by label and clearance."),("Time-based access control","That limits access to certain hours.")],'mac')
Q('rbac','4.5',1,"A hospital assigns permissions to Nurse, Pharmacist and Billing. New hires get rights by being placed in one of those. Which model is this?",
  "Role-based access control","Permissions are tied to roles, and users receive them by taking on a role.",
  [("Discretionary access control","There, each owner hands out access personally."),("Mandatory access control","That uses labels and clearances."),("Rule-based access control","That applies conditions, such as source address, to everyone.")],'rbac')
Q('pw63b','4.5',1,"A company forces password changes every 60 days and requires a symbol and a number. Which update matches current NIST guidance?",
  "Drop both rules, require longer passwords and block known-breached ones","NIST says no composition rules and no periodic changes; change a password when it is compromised.",
  [("Shorten the cycle to 30 days","NIST says verifiers must not require periodic changes."),("Require two symbols instead of one","NIST says composition rules must not be imposed."),("Ban password managers","NIST says verifiers must allow them.")],'63b')
Q('secretscan','4.6',1,"Developers sometimes commit API keys by accident. Which automated pipeline check targets this problem directly?",
  "Secret scanning","Tools such as gitleaks look for credentials in code, so a commit can be caught before it spreads.",
  [("Dependency scanning","That looks for known flaws in third-party libraries."),("Signed commits","They show who made a commit, not what is inside it."),("Dynamic application testing","That attacks the running app and doesn't read the repository.")],'cicd')
Q('desired','4.6',1,"An automation tool compares each server's settings with a defined specification and flags any difference. What is the specification describing?",
  "The desired state","It defines the state the organization wants, so actual settings can be compared to it.",
  [("The recovery point","That is a target for how much data may be lost."),("The threat feed","That is outside information about attackers."),("The order of volatility","That is the sequence for collecting evidence.")],'desired')
Q('isolate','4.7',1,"Ransomware is spreading from two workstations. They can be disconnected from the network. What should responders do first?",
  "Isolate the affected systems and leave them powered on","Isolation contains the spread, and staying on preserves evidence in memory.",
  [("Power them off right away","CISA advises this only if they can't be disconnected, because memory evidence is lost."),("Reimage them before looking further","That destroys evidence before anyone knows the scope."),("Email all staff the response plan","Attackers may be watching email, and nothing is contained yet.")],'ransom')
Q('ttx','4.7',1,"The response team sits in a conference room and talks through its roles in a made-up breach. No systems are touched. What is this?",
  "Tabletop exercise","It is a discussion-based session led through a scenario to validate the plan.",
  [("Failover test","That switches real systems to a standby."),("Penetration test","That attacks real systems."),("Parallel processing test","That runs a recovery system alongside production.")],'ttx')
Q('volatility','4.8',1,"A compromised server is still running. Which evidence should be collected first?",
  "Memory contents","Collect from most to least volatile. Memory disappears when power is lost.",
  [("Files on the hard disk","Disk data survives much longer than memory."),("Last month's backup tapes","Archival media is the least volatile."),("The network diagram","Physical layout changes slowly and can wait.")],'vol')
Q('custody','4.8',1,"In court, the defense asks who held a seized laptop each day and why it moved between offices. Which record answers this?",
  "Chain of custody","It tracks who handled evidence, when it was collected or moved, and why.",
  [("Risk register","That records risks."),("Change log","That records system changes."),("Service level agreement","That sets service expectations.")],'coc')
Q('writeblock','4.8',1,"An examiner must view a suspect drive without altering it. What should be used?",
  "Write blocker","It lets the drive be examined while preventing any writes to it.",
  [("Disk defragmenter","That rewrites data on the drive."),("Full disk encryption","Encrypting the drive would change it."),("Antivirus quarantine","That moves files, which alters the evidence.")],'wb')
Q('ipfix','4.8',1,"An investigator wants to know which hosts talked, on which ports, and how many bytes moved. No packet contents are needed. Which source fits best?",
  "Flow records (NetFlow/IPFIX)","A flow record holds properties such as addresses, ports and byte totals for a conversation.",
  [("Full packet capture","It would work, but it stores contents that aren't needed."),("Memory dump","That shows what was running on one machine."),("Surveillance footage","That shows people, not network traffic.")],'ipfix')

# ---- 5.0 Security Program Management and Oversight (14) ----
Q('bcp','5.1',1,"Which plan explains how a company keeps its key business processes running during and after a major disruption?",
  "Business continuity plan","It documents how mission and business processes are sustained during and after a disruption.",
  [("Disaster recovery plan","That focuses on recovering information systems, often at another facility."),("Acceptable use policy","That tells users how they may use company systems."),("Vulnerability disclosure policy","That tells researchers how to report flaws.")],'bcp')
Q('drp','5.1',1,"A fire destroys the server room. Which document has the steps for bringing the information systems back at another facility?",
  "Disaster recovery plan","It is the written plan for recovering systems at an alternate facility after a major failure.",
  [("Business impact analysis","That measures what a disruption does. It has no recovery steps."),("Clean desk policy","That covers papers and screens left in the open."),("Memorandum of understanding","That records an understanding between parties.")],'drp')
Q('ale','5.2',1,"A stolen laptop costs the company $4,000. It loses about three a year. What is the annualized loss expectancy?",
  "$12,000","ALE = SLE x ARO, so $4,000 x 3 = $12,000.",
  [("$4,000","That is the loss from one event (SLE)."),("$1,333","That divides instead of multiplying."),("$7,000","That isn't a product of the loss and the yearly rate.")],'ale')
Q('residual','5.2',1,"A company adds MFA and training, yet some phishing risk is still left. What is the remainder called?",
  "Residual risk","It is the risk that remains after controls are applied.",
  [("Inherent risk","That is the level before controls."),("Risk appetite","That is how much risk the company is willing to take."),("Risk transfer","That is shifting risk to another party.")],'resid')
Q('register','5.2',1,"An auditor asks for the central record of current risks, including accepted ones and those with a planned fix. What should be shown?",
  "Risk register","It is the central record of current risks and related information.",
  [("Asset inventory","That lists what the company owns."),("Audit charter","That sets the authority and scope of the audit function."),("Playbook","That gives steps for handling an incident.")],'reg')
Q('appetite','5.2',1,"A board states the broad amount of risk it will accept to enter a new market. What has it defined?",
  "Risk appetite","It is the broad amount of risk an organization is willing to accept in pursuit of its goals.",
  [("Residual risk","That is what is left after controls."),("Exposure factor","That is the share of an asset's value lost in one event."),("Single loss expectancy","That is the cost of one event.")],'app')
Q('sla','5.3',1,"A cloud vendor must promise a response time and an uptime level, with consequences for missing them. Which agreement covers this?",
  "Service level agreement (SLA)","It commits the provider to stated performance, such as reliability and response times.",
  [("Non-disclosure agreement (NDA)","That protects confidential information."),("Memorandum of understanding (MOU)","That records shared intent and usually sets no measured service targets."),("Request for information (RFI)","That gathers facts before choosing a vendor.")],'sla')
Q('roe','5.3',1,"Before a hired firm starts a penetration test, which document sets what it may do, and within which limits?",
  "Rules of engagement","They are set before testing and authorize the team to perform defined activities.",
  [("Service level agreement","That sets service performance, not test limits."),("Risk register","That lists risks."),("After-action report","That is written once the work is done.")],'roe')
Q('attest','5.4',1,"A vendor signs a statement saying it has met a specified set of security requirements. What is this statement?",
  "Attestation","It is a statement that specified requirements have been met.",
  [("Legal hold","That is an order to preserve records."),("Sanction","That is a penalty."),("Exemption","That excuses someone from a requirement.")],'attest')
Q('passive','5.5',1,"A tester studies public records and job ads but sends no packets to the target. Which type of reconnaissance is this?",
  "Passive","Passive testing involves no direct interaction with the target.",
  [("Active","That touches the target, for example with a port scan."),("Physical","That involves entering or observing the site in person."),("Destructive","Nothing is being damaged.")],'passive')
Q('unknownenv','5.5',1,"Testers receive only the company name and no internal details. Which kind of penetration test is this?",
  "Unknown environment","Also called black box: the testers assume no knowledge of the internals.",
  [("Known environment","There, testers get full internal details."),("Partially known environment","There, testers get some internal details."),("Tabletop","That is a discussion exercise.")],'black')
Q('audit','5.5',1,"A company wants an independent review of its records to check that controls are adequate and policies are followed. What does it need?",
  "An audit","It is an independent review of records and activities to assess controls and compliance.",
  [("A self-assessment","That is done by the team itself, so it isn't independent."),("A vulnerability scan","That checks systems for flaws, not policy compliance."),("A phishing simulation","That tests how users react to fake lures.")],'audit')
Q('roletrain','5.6',1,"Developers get secure coding lessons while finance staff learn to spot invoice fraud. What approach is this?",
  "Role-based training","Material is assigned according to the tasks each work role requires.",
  [("Annual all-staff training","That gives everyone the same content."),("Onboarding training","That is about timing (new hires), not job tasks."),("Corrective training","That follows a mistake or violation.")],'rbt')
Q('verifyphish','5.6',1,"An email that appears to be from a supplier asks staff to call a new number about a payment. What should training tell them to do?",
  "Contact the supplier using a number they already know","Verify through a separate trusted channel, never through details in the message.",
  [("Call the number in the email to check","That reaches whoever sent the message."),("Reply and ask if it is real","The reply goes back to the possible attacker."),("Use the unsubscribe link","CISA advises against clicking any link in a suspicious message.")],'phish')

DOM = {'1':16,'2':24,'3':19,'4':27,'5':14}
def main(out):
    objs = json.load(open(os.path.join(out,'objectives.json')))
    known = {o['id'] for d in objs['domains'] for o in d['objectives']}
    ids = [i['id'] for i in ITEMS]; assert len(ids)==len(set(ids)), 'dup id'
    for it in ITEMS:
        assert it['obj'] in known, it['id']; assert len(it['wrong'])==3, it['id']
        opts=[it['right']]+[w['t'] for w in it['wrong']]; assert len(set(o.lower() for o in opts))==4, it['id']
        assert it['src']['url'].startswith('https://'), it['id']
    n = {k: sum(1 for i in ITEMS if i['obj'][0]==k) for k in DOM}
    miss = sorted(known - {i['obj'] for i in ITEMS}); assert not miss, miss
    data = dict(id='mcq', version='1.0.0', exam='SY0-801', checked='2026-12-21',
      status='Original questions. Every source page was opened and read on 2026-12-21; a separate reader answered every item blind and matched the key.',
      counts=dict(total=len(ITEMS), scenario=sum(i['sc'] for i in ITEMS), byDomain=n), items=ITEMS)
    json.dump(data, open(os.path.join(out,'mcq.json'),'w'), indent=1, ensure_ascii=False)
    print(data['counts'], {k: round(100*v/len(ITEMS),1) for k,v in n.items()}, 'target', DOM)
if __name__ == '__main__': main(sys.argv[1] if len(sys.argv)>1 else 'packs')

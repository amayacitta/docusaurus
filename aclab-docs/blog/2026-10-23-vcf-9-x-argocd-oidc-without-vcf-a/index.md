---
slug: vcf-9-x-argocd-oidc-without-vcf-a
title: VCF 9.x ArgoCD OIDC without VCF-A
authors: [ac]
tags: [vcf, vks, vmware]
date: 2026-10-23
image: https://amayacitta.co.uk/wp-content/uploads/2026/10/image-34-1024x434.png
---

This is a quick post to explain how to configure OIDC on a standard ArgoCD instance when not using VCF-A, as per a [prior post](https://amayacitta.co.uk/vks-9-1-1-via-vcfa-argocd/). Standard Argo uses a OIDC spec as part of the upstream ArgoCD operator.

<!-- truncate -->

## Supervisor Service

First off, you will need to go grab the ArgoCD supervisor service from the [Broadcom download site](https://support.broadcom.com/group/ecx/productfiles?subFamily=vSphere%20Supervisor%20Services&displayGroup=ArgoCD%20Service&release=1.2.0&os=&servicePk=546088&language=EN). The latest version as of today is 1.2.0. You will want to have the software depot configured as per [this article](https://amayacitta.co.uk/vks-9-1-1-air-gapped-with-regional-harbor/).

![](https://amayacitta.co.uk/wp-content/uploads/2026/10/image-28-1024x384.png)

Once grabbed, head to vCenter > Supervisor Management > Services and add a new service. Upload the ArgoCD YAML file.

![](https://amayacitta.co.uk/wp-content/uploads/2026/10/image-29.png)

Then go to the Supervisors tab > go to your supervisor > configure > Supervisor Services > Overview. Under the Available tab, you will see ArgoCD, which you can install. Complete the standard wizard; there is no requirement to add any particular configuration.

What this will do is stand up the Argo CD operator, which you can read about [here](https://argocd-operator.readthedocs.io/en/latest/). This permits the creation of ArgoCD instances using standard K8S object definitions, in particular the ArgoCD API object.

![](https://amayacitta.co.uk/wp-content/uploads/2026/10/image-30-1024x121.png)

## Create an ArgoCD Namespace

Next, we need a namespace for an ArgoCD instance. In this example, I created one called “argocd”; however you can add as many as you like – you may want multiple for different development teams, business units, etc. When it comes to this route without VCF-A, you are going to need to create ArgoCD manifests for each required instance.

You can create a namespace from vCenter > Supervisor Management > Supervisors > Click on Supervisor > Namespaces > New Namespace.

![](https://amayacitta.co.uk/wp-content/uploads/2026/10/image-31-1024x254.png)

Once added, configure a storage policy and RBAC as required by selecting what is needed from the storage role and permission tab. In this lab example, everyone has full admin, so I have no need to do this.

## Configure Identity Broker

Identity broker can be used as an OIDC IdP. To do this, log in to VCF Operations and go to Manage > Identity and access > VCF SSO overview. At the bottom, under Other components, you can click Add component.

![](https://amayacitta.co.uk/wp-content/uploads/2026/10/image-33.png)

I cannot paste my exact configuration due to this being on my work lab; however, you will want to enter a name and set the redirect URI as the A record you have designated for Argo, with /auth/callback at the end. I.e. `https://argocd.aclab.uk/auth/callback`. Do not create this A record just yet; for now, just note down what you will be using. For the ArgoCD CLI, you will also want to add a second redirect URI of `http://localhost:8085/auth/callback`.

Once added, click Generate OIDC client and copy the Issuer, Client ID and Client Secret into a text file for use later in the ArgoCD instance. Click Save, and we are done.

## Create ArgoCD Instance

Next, we need to connect to the namespace so we can deploy ArgoCD.

```bash
## connect to supervisor with basic vidb auth
vcf context create <supervisor-name> --endpoint <supervisor-address> --username <sso-username> --insecure-skip-tls-verify --auth-type basic

## switch to the argocd context
vcf context use <supervisor-name>:argocd
```

Once in you can spawn your own ArgoCD instance by using [this example](https://github.com/amayacitta/vcf9-lab/blob/main/argocd/argocd-oidc.yaml) on GitHub.

```bash
## create argocd instance with oidc
k apply -f argocd-oidc.yaml
```

Once done, you will need to grab the service address. The system will provision a layer 4 service of type LoadBalancer, which will provision an external IP address. You can grab the external IP address using the following command.

```bash
## grab external IP
k get svc -n argocd argocd-server
```

Now go into your DNS environment and set up an A record for this using the name we used earlier as the redirect URI. I.e. argocd.aclab.uk.

## Validate

Now we can head to that address in the browser; alongside the username and password will be a box saying Login via VIDB. This is the OIDC spec within the [ArgoCD manifest](https://github.com/amayacitta/vcf9-lab/blob/main/argocd/argocd-oidc.yaml) we deployed earlier.

![](https://amayacitta.co.uk/wp-content/uploads/2026/10/image-34-1024x434.png)

Once we log in, it will automatically authenticate using SSO from the existing session we already have open from vCenter. If you’ve never logged in before, you will be redirected through the VIDB SSO login process. If you look at user info, you will see the associated groups.

![](https://amayacitta.co.uk/wp-content/uploads/2026/10/image-36.png)

For group mappings, take a look at the snippet below from the ArgoCD manifest; this means that users who are present in ArgoCDAdmins are granted the admin role in ArgoCD. You’ll need to make sure that group is mapped into Identity Broker for it to work.

```yaml
apiVersion: argocd-service.vsphere.vmware.com/v1alpha1
kind: ArgoCD
metadata:
  name: argocd
  namespace: argocd
spec:
  rbac:
    policy: |
      g, "ArgoCDAdmins@corp.aclab.uk", role:admin
    policyMatchMode: glob
    scopes: '[group_names,roles,preferred_username]'
```

Note: if we want to login with the default admin non-oidc user, we can grab the password with the following command.

```bash
## grab password
k get secret -n argocd argocd-initial-admin-secret -o jsonpath='{.data.password}' | base64 -d
```

For reference, the Broadcom API doc for the ArgoCD instance is [here](https://developer.broadcom.com/xapis/argocd-service-api/latest/api-docs.html). It certainly helps to know what all the configurable bits are, without having to kubectl explain for everything.

---
slug: vks-9-1-1-via-vcf-a-with-avi-load-balancer
title: VKS 9.1.1 via VCF-A with AVI Load Balancer
authors: [ac]
tags: [vcf, vks, vpc]
date: 2026-09-22
image: https://amayacitta.co.uk/wp-content/uploads/2026/09/image-113-1024x207.png
---

This article explores a modern deployment of VKS clusters using VPC networking, AVI Load Balancer and VCF Automation All Apps. This will be a different path from my prior VKS articles. Stay tuned for the end-to-end setup; there are many steps and pre-requirements which I will try to capture in a single article. This will be a big one, but hopefully it will explain the setup end-to-end.

<!-- truncate -->

## Introduction

The use of VCF-A to deploy VKS is, let’s be honest, the future of VCF. Features like self-service namespaces are on the roadmap for deprecation unless deployed via VCF-A. Over time, more and more will be wrapped into VCF-A, with a goal of being able to consume as many VCF services as possible through VCF-A.

New in 9.1.1 is the use of AVI 3.21.3, which includes the ability to deploy the service engine management network interfaces directly onto a VPC subnet. This further reduces the number of steps required to configure things.

I have already configured [Identity Broker](https://amayacitta.co.uk/vcf-9-1-identity-broker/) with 9.1.1 and my lab AD controller, though for this one I moved the DC into the standard VCF VM VLAN outside of NSX. This allowed me to have a more simplistic setup. The only difference I have seen from 9.1 is the ability to query the Identity Platform on demand, rather than do a full pull of all identity objects up front.

## Preparation

First, we pre-create DNS records. For my lab, I added the following to my MikroTik router. This adds both forward and reverse records automatically.

```bash
## add forward and reverse records for VCF-A
/ip dns static add address=10.166.101.14 comment="VCF Automation" name=auto01.aclab.uk type=A
/ip dns static add address=10.166.101.15 comment="VCF Automation Runtime" name=auto-platform.aclab.uk type=A

## add forward and reverse records for a single node AVI deployment
/ip dns static add address=10.166.101.27 comment="AVI CP VIP" name=avi.aclab.uk type=A
/ip dns static add address=10.166.101.28 comment="AVI VP 01" name=avi01.aclab.uk type=A

## add forward and reverse records for the supervisor
/ip dns static add address=10.166.101.160 comment="Tanzu Supervisor VIP" name=sup01.aclab.uk type=A
```

## NSX Edges

In order to use All Apps mode in VCF-A, you must leverage VPC networking within NSX. Currently, this is a brand-new 9.1.1 build, so we must first configure NSX. Although 9.1.1 supports VPC networking with VLANs, we will configure a centralised configuration with VTEPs on the ESX transport nodes, NSX edge nodes and BGP peering with the external MikroTik router. The setup hasn’t changed much from my original 9.0.2 guide [here](https://amayacitta.co.uk/vcf9-lab/#nsx-networking).

However, for shits and giggles and to get an up to date set of screenshots, I will document the path when deploying from NSX manager not from vCenter (both do the same thing)

Login to NSX manager > networking > VPC connectivity > Transit gateways > Click the setup network connectivity link.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-39-1024x326.png)

Select a centralised connection to use an edge cluster with T0, etc.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-45-1024x522.png)

Accept the prerequisites and continue.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-46-1024x579.png)

Enter the edge cluster name, form factor, and passwords, then click Add. The recommendation is to use large when deploying a Supervisor and VKS, etc. However, we are integrating AVI, so there is less load required. The only load balancers deployed in NSX will be the distributed type.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-47-1024x555.png)

Enter edge node 01 details. For this setup, make sure you untick the “use the host overlay network configuration from the selected vSphere cluster” This is because we are using dedicated edge transport VLAN 105, not VLAN 104, where the host is.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-49-1024x608.png)

Select the pNICs, which it grabs from the vDS switch.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-50-1024x397.png)

Enter VLAN 105 for the edge VTEP and, from the three dots, create a new IP pool.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-51-1024x421.png)

Enter a name and description. Click Set on subnets, then add subnet > IP ranges. Click Add, then Apply.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-52-1024x292.png)

Click Set on Subnets, then Add subnet > IP ranges. Click Add, then Apply.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-53-1024x406.png)

This will return to the address pool screen, where you can click save.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-54-1024x444.png)

Confirm the details, then click Apply.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-55-1024x621.png)

Back on the edge cluster screen, select edge01, click clone, and change the required details for edge node 02.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-56-1024x184.png)

Enter the missing details and click apply.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-57-817x1024.png)

Uncheck the auto generate passwords, enter them and then click next.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-58-1024x585.png)

Click next. Add the edge gateway details. We are using the name “parent” in case we later play with VRFs; if we do this, the VRF, in a way, becomes a “child”. This labelling helps with understanding.

We are using external block 10.166.112.0/20, which is not configured on the underlay but will be advertised to it from NSX. The external IP block must be able to be routable from the wider network. A /20 network will give us 16 x /24 in total. If we ever did deploy public CIDRs for Antrea, then each node would require a single /24 for the podCIDR, so this protects us for a small lab of this size.

For the private transit gateway IP blocks, I have left the default 172.31.0.0/16 address. From the three dots, create a new external IP block.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-59-1024x297.png)

Enter the details and click save to go back to the prior screen.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-60-1024x462.png)

Complete the rest of the configuration, then click set on edge01.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-61-1024x615.png)

We only need 1500 MTU, as these are used for the VLAN uplinks to the underlay. Most environments will be routing at Layer 3 using a 1500 MTU for this purpose. Our MikroTik router is configured as such.

In an enterprise network, these addresses would usually be the top-of-rack switches or firewalls, which are enabled for BGP. Enter the details. I am not using authentication in my lab; usually, you would if it were a production environment. Click Next.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-62-1024x760.png)

Configure the second uplink for edge01, then click Apply.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-63-1024x760.png)

Click Set on edge02 and complete the two uplinks. The GUI detects that the same BGP peer is used, so it keeps the config identical and stops you from modifying it.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-65-1024x781.png)

Ditto for edge02 uplink 02. Click Apply.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-66-1024x781.png)

At this point click next, review the summary screen and click deploy when happy.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-67-1024x666.png)

At this point, the edges will be deployed, along with all of the relevant NSX configurations.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-68-1024x107.png)

After around 5 minutes, the edges will boot and configure themselves. Once complete, validate BGP with the following commands run from the MikroTik switch. This command shows the BGP routes which have been advertised from the NSX edge cluster nodes.

![](https://amayacitta.co.uk/wp-content/uploads/2026/02/image.png)

This command shows what MikroTik call “connections”, but in usual BGP language, it is the BGP neighbour summary command. You can clearly see that the number of prefixes exchanged is 3.

![](https://amayacitta.co.uk/wp-content/uploads/2026/02/image-19-1024x423.png)

## NSX Configuration

### General Settings

From NSX go to system > fabric > profiles > node profiles and configure the time zone and a correct timezone and search domain.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-72-1024x520.png)

Additionally, we will want to prepare the VPC configuration for the use of the Supervisor. From VPCs > Profiles > VPC connectivity profile > edit the default profile. Set the default outbound NAT.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-71-1024x387.png)

Also under VPC service profile > default VPC service profile. Configure DNS and NTP servers, these are used when DHCP is deployed.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-70-1024x397.png)

From System > Fabric > Edges > expand the edge cluster > click the three dots on an edge node, then click Change SSH Configuration. Enable SSH; this helps with debugging and diagnostics for the lab.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-73-1024x534.png)

### VPC for AVI Management

New in 9.1.1 and AVI 32.13 is the ability to connect the AVI service engines directly to a VPC; in prior versions, this was not possible. In order to do this, we need an NSX project with the associated VPC and subnet to host the service engine network interfaces.

If you want to use the default NSX project, this is possible. [As per this document](https://techdocs.broadcom.com/us/en/vmware-security-load-balancing/avi-load-balancer/avi-load-balancer-vmware-cloud-foundation/9-1/build-and-deploy-avi-91/configure-the-cloud-connector-for-the-nsx-cloud/configure-nsx-cloud-networks.html#task_1_id-2b36bd7d-898f-41a6-b877-41e5f3098846), you will have to run additional commands in the AVI Shell.

```bash
## allow AVI to use the default NSX project
[admin]: > configure cloud <nsx-cloud-name>
[admin]: cloud> nsxt_configuration
[admin]: cloud:nsxt_configuration> management_network_config
[admin]: cloud:nsxt_configuration:management_network_config> overlay_segment
[admin]: cloud:nsxt_configuration:management_network_config:overlay_segment> 
tier1_lr_id /orgs/default/projects/default/vpcs/test-1
segment_id /orgs/default/projects/default/vpcs/default-vpc/subnets/test-subnet
[admin]: cloud:nsxt_configuration:management_network_config:overlay_segment> save
```

One can argue that sticking with a VLAN-backed NSX segment is significantly easier, and to be honest, I think so too. My [recent AVI article](https://amayacitta.co.uk/vks-9-1-with-avi-load-balancer-and-nsx-vpc/#avi-management-network) already has VLAN-backed segments, so for this one I will go with the new VPC approach. I’ll be using a dedicated NSX project in my case.

To configure, from NSX at the top select the default project and then manage.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-75.png)

Click Add Project and enter an appropriate name, i.e. Avi.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-76-1024x456.png)

Click Set on External Connections and select the default gateway connection for the only t0 gateway in the environment; this is the one we added earlier during the Edge Setup. A

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-77.png)

Also add this to the external connections for the Default Transit Gateway. Click Apply.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-78.png)

Click Set on Edge/Virtual network appliance clusters and select the edge cluster for both VPC services and default connectivity profile.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-79.png)

Click set on external IP blocks and select the /20 external IP block we created earlier during the network connectivity wizard.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-80.png)

Review the configuration and click save when happy.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-81-1024x461.png)

Select the Avi project at the top.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-82.png)

Go to VPC > Profiles > Edit the VPC connectivity profile. Click the three dots to the right of Private-Transit gateway IP blocks and create new; enter the name “Day0 Private Tgw Ip Block”, which is the normal default name for this object. Enter 172.31.0.0/16 for the CIDR range; this can overlap with the default NSX project, as it’s purely for internal communication within this particular Avi Project and VPC. Click Save.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-84-1024x387.png)

Back on the Default VPC Connectivity Profile, enable N-S services and also Default Outbound NAT.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-85-1024x381.png)

Go to the VPC service profile tab and edit the default VPC service profile. Add the DNS and NTP servers, and make sure the DHCP server configuration is set to Enabled. Click Save.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-86-1024x410.png)

From VPCs > Virtual Private Clouds > click Add VPC. Give the VPC a name, i.e. “avi-se”. Under Advanced settings, enable the AVI load balancer and click Save and Go Next. This is the flag needed to allow the integration. As per the [official documentation](https://techdocs.broadcom.com/us/en/vmware-security-load-balancing/avi-load-balancer/avi-load-balancer-vmware-cloud-foundation/9-1/build-and-deploy-avi-91/configure-the-cloud-connector-for-the-nsx-cloud/configure-nsx-cloud-networks.html#task_1_id-2b36bd7d-898f-41a6-b877-41e5f3098846), you will need to ensure that whatever subnet is used can route back to the AVI control plane for registration and orchestration.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-87.png)

From the summary of additional configurations, click the subnet 1 link to add a subnet.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-88.png)

Click Add Subnet. I am choosing to provision a public subnet, as I want the CIDR to be available to my physical underlay; this will make things easier should I wish to SSH directly into the service engine. Without this, I would have to attach a jump box or perhaps assign an external IP to the SE itself. Using public is just easier in my view; however, private, according to the documentation, is fully supported.

Give it a name, i.e. “se-mgmt”, then under DHCP configuration, select DHCP server, drop in a description and then click Save.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-89-1024x517.png)

This will show up next to the default Services Subnet.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-90-1024x240.png)

Click Close to return to the prior VPC screen, and click Finish. As we can see, we now have 2 subnets. We can attach this new VPC subnet later when we configure the AVI control plane.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-91-1024x447.png)

## Deploy AVI Control Plane

If using an offline depot, ensure you have downloaded the binaries by following the [VCF 9.1.1 build article](https://amayacitta.co.uk/how-to-build-an-offline-depot-for-vcf-9-1-1/). With the binaries in place you will be free to download the AVI OVA from VCF Operations > Build > Lifecycle > VCF Instances > Instance > Component Versions > Manage Components > Install AVI Load Balancer.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-35.png)

Thankfully with 9.1.1 you no longer need to add anything to /home/vcf/feature.properties on the SDDC manager to allow it to deploy a simple mode. This works straight out of the box. Follow the wizard selecting small.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-36.png)

Enter the password, select simple, enter the node IP, the cluster FQDN and cluster name. As this is bound to the management domain, I’ve used home-m01-avicl01 for the cluster name.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-37-1024x618.png)

Review and finish to deploy AVI 32.1.3.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-38-1024x618.png)

## Install VCF Operations AVI Management Pack

From VCF Operations, go to Operate > Administration > Integrations > Solutions Catalogue and search for AVI. Download both packs.

![](https://amayacitta.co.uk/wp-content/uploads/2026/06/image-176-1024x572.png)

Back in the solutions catalogue > downloaded, install them one at a time.

![](https://amayacitta.co.uk/wp-content/uploads/2026/06/image-177-1024x572.png)

Back in Integrations > accounts, click Add and select AVI Load balancer.

![](https://amayacitta.co.uk/wp-content/uploads/2026/06/image-178-1024x348.png)

Enter the details for the controller, click validate, accept the certificate then click add.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-41.png)

Back on Integrations > Accounts, you will see the AVI listed and it will show as status collecting. At which point, the AVI will be visable from Operations.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-42.png)

## Configure AVI Content Library

From vCenter, add a blank, non-subscribed content library for AVI. Enter an appropriate name.

![](https://amayacitta.co.uk/wp-content/uploads/2026/06/image-53.png)

Leave the content library on the default settings.

![](https://amayacitta.co.uk/wp-content/uploads/2026/06/image-54-1024x387.png)

Do not apply the default security policy, else the SE deployments will fail.

![](https://amayacitta.co.uk/wp-content/uploads/2026/06/image-98-1024x297.png)

Select a datastore to store the artefacts, click Next and Finish.

![](https://amayacitta.co.uk/wp-content/uploads/2026/06/image-56-1024x346.png)

## Configure AVI Control Plane

We can now log in to the AVI Cluster FQDN. Add an encryption passphrase, DNS server and search suffix.

![](https://amayacitta.co.uk/wp-content/uploads/2026/06/image-33.png)

Click Next and configure SMTP. I select None in the lab.

![](https://amayacitta.co.uk/wp-content/uploads/2026/06/image-35.png)

Under multi-tenant, if you leave the defaults, your networking and service engines will be inside a common “admin” tenant and VRF. This is configurable later under system settings.

There are some decent sections in the official documentation which explain tenants very well. Read [this](https://techdocs.broadcom.com/us/en/vmware-security-load-balancing/avi-load-balancer/avi-load-balancer/31-2/vmware-avi-load-balancer-administration-guide/tenant-settings/tenants-versus-se-group-isolation.html) and [this](https://techdocs.broadcom.com/us/en/vmware-security-load-balancing/avi-load-balancer/avi-load-balancer/31-2/vmware-avi-load-balancer-administration-guide/tenant-settings/tenant-scoped-clouds.html). Bear in mind that the selection of defaults here will still allow VCF-A to work with its tenant provisioning. Click Save.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-43.png)

Go to Administration > Licensing. The enterprise tier in prior versions no longer exists; select the On-premise licence hub option. By default, a legacy 90-day evaluation is present.

![](https://amayacitta.co.uk/wp-content/uploads/2026/06/image-97-1024x316.png)

Under Administration > System Settings, leave the certificates as they are. These are now automatically generated and imported by the VCF-Ops workflow. If you change these, it will break things.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-44-1024x368.png)

### Configure IPAM and DNS Profiles

Next, from Templates> IPAM/DNS Profiles, create a basic IPAM profile. Ignore networks and clouds for now. Click Save.

![](https://amayacitta.co.uk/wp-content/uploads/2026/03/image-435-1024x545.png)

Also, create a basic AVI DNS profile. Set the domain name to a subdomain. This will be used via a DNS delegation later. The default TTL is 30 seconds, making the DNS cache short-lived. Click Save.

![](https://amayacitta.co.uk/wp-content/uploads/2026/06/image-42-1024x743.png)

Both profiles should show.

![](https://amayacitta.co.uk/wp-content/uploads/2026/03/image-437-1024x226.png)

### Tweak System-DNS Profile

From templates > profiles > application > edit the System-DNS profile.

Change the options for invalid DNS query processing to “Respond to unhandled DNS requests” This will speed up DNS resolution by responding to DNS clients with a NOERROR response for invalid requests, i.e. when a client asks for an IPv6 AAAA address but there are only IPv4 addresses available.

![](https://amayacitta.co.uk/wp-content/uploads/2026/04/image-359-1024x320.png)

Under domains, add start of authority records for the domains which we will be hosting on the AVI.

![](https://amayacitta.co.uk/wp-content/uploads/2026/06/image-43-1024x291.png)

### Configure NSX Cloud

From Infrastructure > Clouds > Edit the default auto created NSX cloud. Ignore the initial error, this gets resolved when we configure the rest of the settings. Most of the default configuration is good, what we need to do is select the new VPC connectivity radio box for the management network. We can then select the project, VPC and subnet we created earlier.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-92-1024x287.png)

Under Data Networks, select the transport zone used for VCF, in my lab, this is called “overlay-tz-mgmt-nsxt”. At this point, we could add an additional data segment for the authoritative DNS server within AVI, which is ultimately used for GSLB. I have done this in other articles, and given how long this one is becoming, I will skip this. If you’re interested in GSLB, [this](https://amayacitta.co.uk/vks-9-1-with-avi-load-balancer-and-nsx-vpc/#avi-vipdata-network) and [this](https://amayacitta.co.uk/argo-cd-and-avi-multi-cluster-gslb/) one are good starting points.

As such I will leave the data networks empty; these are automatically populated when we consume VPC networks with AVI integration.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-93-1024x344.png)

Edit the vCenter server and attach the content library we created earlier.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-97-1024x743.png)

Under IPAM/DNS select the two profiles we created earlier.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-94-1024x194.png)

Then finally add a DNS resolver, click Save.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-95.png)

Click Save again to complete the NSX cloud setup. After a short period of time configuring…

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-96-1024x254.png)

The NSX cloud will compete and go green. Note no specific network configurations are needed under

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-98-1024x252.png)

### Configure Service Engine Group

From the AVI control plane, go to Infrastructure > Cloud Resources > Service Engine Group > select the cloud we created earlier and edit the Default-Group. This is the shared group which is used for all service engines deployed across the NSX Project. Each NSX project will get its own AVI tenancy.

This is different to NSX Classic with AVI, in which it becomes the template from which the vSphere supervisor service engine groups are cloned.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-99-1024x243.png)

Modify the placement settings.

- Configure the control plane to have enough service engines for your environment. In my lab, I configured active/active with 2 active and 0 buffer. Read [this article](https://techdocs.broadcom.com/us/en/vmware-security-load-balancing/avi-load-balancer/avi-load-balancer/31-2/vmware-avi-load-balancer-installation-guide/preparing-for-installation/avi-load-balancer-performance-datasheet/avi-load-balancer-performance-datasheet-forvcenter-cloud.html) to understand what kind of performance to expect from the service engines.

- Enable service engines to self-elect without the control plane.

- Enabled distributed placement, meaning the virtual servers will spread across all available service engines. As we have selected active/active, this is default.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-100-1024x688.png)

You can also prefix the AVI service engines for easier visibility. This will link up with the object prefix in the cloud; the final prefix will be vcf_avi, i.e. the service engine will become vcf_avi-se-&lt;5 random letters>

![](https://amayacitta.co.uk/wp-content/uploads/2026/03/image-483.png)

Set the vSphere storage policy so the SE’s come up on the right datastore.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-101-1024x179.png)

Set the scope to determine the compute cluster and also force a datastore to be selected, also specify the VM folder in vCenter to be used.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-112.png)

Everything else can remain default; click save.

### Configure NSX Cloud Networks

Next, from Infrastructure > Cloud Resources > Networks, we would ordinarily create the subnets for the AVI Management network. However, this is the new VPC method, and it works without any additional configuration. DHCP is enabled on the subnet and is set in the NSX cloud and se-mgmt network by default.

## Supervisor Deployment

The next step is to get the vSphere supervisor online. Since we have fully registered AVI with NSX, when we initiate the control plane, the VIPs will automatically attach to AVI, not the NSX Load Balancer. That said, the distributed NSX load balancer for Kubernetes ClusterIP services will still reside within NSX.

We will deploy the supervisor directly to the standard VM management VLAN. Given that this is another pattern of deployment compared to earlier versions in my other articles, I have created a new JSON for 9.1.1, which you can download from my GitHub [here](https://github.com/amayacitta/vcf9-lab/blob/main/tanzu/supervisor/vpc-9.1.1/wcp-config-home-m01-cl01-sup01.json). The first IP in the usual block of 5 will become the Kubernetes VIP, then the other four will be used for each node, plus a spare for upgrades.

Follow [this 9.1.1 Offline Depot article](https://amayacitta.co.uk/how-to-build-an-offline-depot-for-vcf-9-1-1/) first to configure the offline depot with all of the required artefacts. We then need to add the VKR and Supervisor OCI image content libraries. I’ve covered this [here](https://amayacitta.co.uk/vcf-9-1-vks-supervisor-content-libraries-with-offline-depot/) before for 9.1; however, in 9.1.1 the steps are far simpler, as the VCF download tool sorts out the OCI images for us. Once downloaded, we can simply use the VCF Fleet Manager lifecycle manager URL to create a content library.

If you’re unsure what command to run, here is the OCI download command. If you specify 9.1, it will also download 9.1.1.

```bash
## download 9.1 and 9.1.1 oci artefacts
/home/vcf/vcf-download-tool/bin/vcf-download-tool artifacts download --depot-download-activation-code-file /home/vcf/activation-code.txt --vcf-version=9.1 --depot-store /var/www/html
```

### Supervisor Releases Content Library

Add a new content library in vSphere.

![](https://amayacitta.co.uk/wp-content/uploads/2026/06/image-8.png)

Click Next and add the Fleet LCM URL:  
[https://fleetlcm.aclab.uk/depot-service/content-gateway/PROD/COMP/SUPERVISOR/lib.json](https://fleetlcm.aclab.uk/depot-service/content-gateway/PROD/COMP/SUPERVISOR/lib.json)

![](https://amayacitta.co.uk/wp-content/uploads/2026/06/image-9-1024x407.png)

Click Next and enable the default OVF security policy.

![](https://amayacitta.co.uk/wp-content/uploads/2026/06/image-10-1024x265.png)

Click Next and select an appropriate datastore to store the CL.

![](https://amayacitta.co.uk/wp-content/uploads/2026/06/image-11-1024x369.png)

Click next and finish.

![](https://amayacitta.co.uk/wp-content/uploads/2026/06/image-12-1024x369.png)

The library will happily sync up.

![](https://amayacitta.co.uk/wp-content/uploads/2026/06/image-13-1024x76.png)

### VKR Content Library

Add a new content library.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-103-1024x311.png)

Click Next, select when needed on download content and add the Fleet LCM URL:  
[https://fleetlcm.aclab.uk/depot-service/content-gateway/PROD/COMP/VKR/lib.json](https://fleetlcm.aclab.uk/depot-service/content-gateway/PROD/COMP/VKR/lib.json)

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-104-1024x386.png)

Click Next and enable the default OVF security policy.

![](https://amayacitta.co.uk/wp-content/uploads/2026/06/image-10-1024x265.png)

ick Next and select an appropriate datastore to store the CL. Click next and finish.

![](https://amayacitta.co.uk/wp-content/uploads/2026/06/image-11-1024x369.png)

### Deploy the Supervisor

At this point we can now deploy the supervisor, go to vCenter > Supervisor Management. Click assign content library and select the supervisor-releases library we created earlier.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-105.png)

Now click Get Started with Config and use the [pre-created JSON file](https://github.com/amayacitta/vcf9-lab/blob/main/tanzu/supervisor/vpc-9.1.1/wcp-config-home-m01-cl01-sup01.json). Click Import.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-108.png)

Follow the wizard through; notice that there is no longer an NSX segment option. I think this was removed in 9.1 and now sets the trend for VPC networking. I believe you can still do NSX segments, but only via the API (however, I’ve not tried).

Review the settings, then click Finish to start the deployment.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-109-978x1024.png)

Once the Supervisor is mostly up, switch the VKR content library to the one we prepared earlier. To do this go to Supervisor Management > Supervisors > Click Supervisor > under Kubernetes Service click edit.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-110.png)

Then select the vks-kubernetes-releases content library we created earlier. By default, the supervisor will unhelpfully deploy itself with a default “Kubernetes Service Content Library”, which syncs with Life Cycle Manager but is not the one we specifically created with pre-downloaded content.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-111.png)

Once added, you can delete the default one the installer creates. You don’t need to wait for the Supervisor to fully deploy to do this.

After a while, if you look in AVI, you will see the VIPs for the supervisor, and things look good. This confirms the plumbing between the AVI service engines and the AVI controller, as well as the data path for the single supervisor node.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-113-1024x207.png)

It’s worth clarifying here that the MGMT NIC is connected to the Avi NSX project VPC and the Data NIC is connected to the Default NSX project VPC services subnet.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-114-1024x218.png)

If you have problems with vSpherelet being deployed, go to the ESX Compute Cluster > Monitor > vSAN > vSAN Health and silence these two alerts. After doing this the ESX image should go compliant.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-115-1024x312.png)

The supervisor will eventually report green.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-116-1024x164.png)

### Upgrade Supervisor Kubernetes Service Version

The default version for 9.1.1 is 3.7.0-embedded+v1.36 which is slightly old as of 16/09/26. We can upgrade this to 3.7.1 following [instructions in my other article here](https://amayacitta.co.uk/tanzu-with-vpc-networking-and-nsx-load-balancer/#deploy-supervisor-services). The short version is to go grab the YAML file from the [VCF Supervisor Services download page](https://support.broadcom.com/group/ecx/productdownloads?subfamily=vSphere%20Supervisor%20Services).

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-117.png)

Go to supervisor management > services > click add new version against Kubernetes Service.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-118-1024x553.png)

Go into the supervisor > configure > supervisor services > overview > manage on Kubernetes Service and flip it to the new version.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-119.png)

If you refresh you will see the service reconciling.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-120-1024x255.png)

Once complete, we’re good to move onto the next step.

## VCF Automation Initial Deployment

This article assumes you have deployed VCF without automation, if you already have this, please skip this section. For those that don’t login to VCF Operations and go to Build > Lifecycle > VCF Management > Add Component > VCF Automation.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-28.png)

Select new, 9.1.1.0 and small. Five addresses will be required for the Kubernetes cluster which will be stood up as part of the VCF stand up. This will run just a single node as its small, which consumes an IP address for the KubeVIP and another for the single node.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-29-1024x386.png)

Select the default VM network, which in my case is VLAN 101. Enter the details as required, the screenshot below shows the configuration used for my lab.

This deviates slightly from my prior VCF Installer [JSON files](https://github.com/amayacitta/vcf9-lab/tree/main/sddc-installer), however, it’s all good, the five addresses you enter are for the Kubernetes nodes, whereas the auto01.aclab.uk and auto-platform.aclab.uk FQDN’s resolve to their own free addresses, these are ultimately attached to the Gateway and HTTPRoute Envoy proxy objects within the cluster.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-30-1024x662.png)

Confirm the summary and click Finish.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-31-1024x403.png)

The process of installing the new node will take some time. VCF Automation has its own dedicated VCF services runtime, which is a single-node Kubernetes cluster in itself. A bootstrap virtual machine will be created from the vcf-services-runtime VM template, which is already in place from the VCFMS Kubernetes cluster as part of the fleet management services.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-33.png)

From the tasks page within VCF management in VCF Operations, you can watch the status.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-32-1024x480.png)

Eventually, the single node will be created, and pods and services will hand off from the bootstrap node.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-34.png)

As outlined in the [performance tweaks section](https://amayacitta.co.uk/vcf-9-1-1-two-node-lab-build/#performance-tweaks) of the two-node lab build, we will want to connect to this node and perform some optimisations. If you connect too early, then the deployments in the prelude namespace will not exist. Hence, the commands are split into ones you can run immediately and ones you run once the prelude namespace deployments are created.

### Run Immediately

```bash
## prepare the automation node with your public ssh key so no password is needed for the future
ssh-copy-id vmware-system-user@10.166.101.151

## ssh and sudo to root
ssh vmware-system-user@10.166.101.151
sudo -i

## export kubectl config to the bash profile so it's easier on next login
cat <<EOF >> ~/.bashrc
alias k=kubectl
export KUBECONFIG=/etc/kubernetes/super-admin.conf
EOF
source ~/.bashrc

## remove fips parameter from grub config file
sed -i 's/ fips=1//g' /boot/grub/grub.cfg
```

### Run Later

You can wait quite some time for the prelude deployments to appear. It’s perhaps time for a coffee break. Ideally, kick off a watch task and wait for the particular deployments to land before running the FIPS disablement commands.

```bash
## wait for the prelude deployments to appear
watch kubectl get deploy -n prelude

## disable fips from k8 deployments
k set env deployment/approval-service-app -n prelude FIPS_MODE=disabled
k set env deployment/catalog-service-app -n prelude FIPS_MODE=disabled
k set env deployment/ebs-app -n prelude FIPS_MODE=disabled
k set env deployment/ccs-infra-eas-app -n prelude FIPS_MODE=disabled
k set env deployment/provisioning-service-app -n prelude FIPS_MODE=disabled

## confirm environmental changes
kubectl get deployment approval-service-app catalog-service-app \
  ebs-app ccs-infra-eas-app provisioning-service-app -n prelude \
  -o jsonpath='{range .items[*]}{"Deployment: "}{.metadata.name}{"\n"}{"FIPS_MODE: "}{.spec.template.spec.containers[*].env[?(@.name=="FIPS_MODE")].value}{"\n\n"}{end}'

## Perform a restart of the deployments
kubectl rollout restart deployment approval-service-app catalog-service-app \
  ebs-app ccs-infra-eas-app provisioning-service-app -n prelude
```

Once the install is complete, perform a reboot of the VCF-A node. FYI the install on my lab took from 21:47 through to 23:27, a total of 1 hour and 40 minutes.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-40-1024x170.png)

## VCF-A All Apps Setup

With AVI, Supervisor and VCF-A deployed, we can continue and set up VCF-A All Apps. For 9.1, this was already covered in [this article](https://amayacitta.co.uk/vcf-9-1-automation-all-apps-setup/), which I will repeat here and note any changes.

The main page will then show the Get Started wizard; click Get Started on the quick start tile. For production use, the recommendation is to perform a manual setup so you get full control.

![](https://amayacitta.co.uk/wp-content/uploads/2026/06/image-117.png)

Enter an organisation name, click next.

![](https://amayacitta.co.uk/wp-content/uploads/2026/06/image-118.png)

Enter a region and select the supervisor. Click next.

![](https://amayacitta.co.uk/wp-content/uploads/2026/06/image-119.png)

Select the storage policy in use; in this case, we are using the default VCF vSAN policy.

![](https://amayacitta.co.uk/wp-content/uploads/2026/06/image-120.png)

Review and complete the wizard.

![](https://amayacitta.co.uk/wp-content/uploads/2026/06/image-121.png)

This will kick off the provisioning process, which will complete after a minute or two.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-121.png)

This will have set up a new NSX project with a single VPC and default Services Subnet.

## VCF-A Provider Configuration

### Harbor Supervisor VCF Service

If you haven’t already, [prep the fleet](https://techdocs.broadcom.com/us/en/vmware-cis/vcf/vcf-service-administration-and-development/9-1/managing-vsphere-kubernetes-service/deploying-vks-in-airgappen-environment/deploy-vks-in-airgapped-environments.html) container registry for an offline install of Regional Harbor. See step 2 for the new method in 9.1.1 using ‘vcf-download-tool depot artifacts upload’. See my [9.1.1 article](https://amayacitta.co.uk/vcf-9-1-1-air-gapped-vks-with-regional-harbor/) for the steps requires to get the fleet prepared.

We can now go ahead and deploy the VCF Harbor service in VCF-A. The installation of Harbor has also been covered in more detail in a 9.1 article [here](https://amayacitta.co.uk/vcf-9-1-automation-all-apps-setup/#regional-harbor-setup); however, this one for 9.1.1 will reveal any changes.

Regional Harbor is the foundation for the non-legacy Supervisor services and is certainly the direction Broadcom are taking for the future. This will mean that connectivity for Supervisor services, VCF plugins and VKS standard packages will reside in a local registry within the Supervisor. This means there is no longer a direct connection to projects.packages.broadcom.com.

Login to the system (provider) organisation within VCF-A.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-122.png)

Head to Infrastructure > Service Management in the VCF-A platform, then click Install on the Harbor tile.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-123-1024x334.png)

Click Accept Certificates and Continue

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-124-1024x326.png)

Select the region you wish to deploy to, remember this is installed on only one Supervisor instance per region, and the same Harbor instance is configured as a container registry for the rest of the Supervisors and VKS Clusters in the region. Click Next.

![](https://amayacitta.co.uk/wp-content/uploads/2026/06/image-134-1024x258.png)

Click next on the regions summary.

![](https://amayacitta.co.uk/wp-content/uploads/2026/06/image-135-1024x258.png)

Click submit on the review and finalise screen.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-125-1024x473.png)

You can watch the installation from the VCF-A page. It’s also possible to look at the connecting supervisor service, which is deployed to the associated supervisor in the VCF-A region.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-131-1024x324.png)

### ArgoCD as a VCF service

Rather than deploying ArgoCD into the supervisor directly, it’s now possible (as a Tech Preview in 9.1.1) to deploy ArgoCD via VCF-A. This brings many benefits, which are outlined in this [blog](https://blogs.vmware.com/cloud-foundation/2026/09/03/from-bottleneck-to-breakthrough-centralizing-gitops-at-enterprise-scale-with-vcf-9-1-1/). Highlights include:

- Automatic OIDC integration with VCF-A

- Self-Service of ArgoCD instances

- Cross-Region Provider Management

- New GitOps service UI allows users to easily attach existing namespaces and VKS clusters

For the deployment, we follow [this article](https://techdocs.broadcom.com/us/en/vmware-cis/vcf/vcf-service-administration-and-development/9-1/using-argo-cd-service/install-argocd-as--vcf-service-in-vcf-automation.html), which outlines that we need to grab the tar file from the offline depot. The internal path is below; you’ll need to enter the VCF username and password, as the COMP directory is protected by an htaccess credential.

[https://depot01.aclab.uk/PROD/COMP/VCF_SERVICE_ARGOCD/vcf-service-argocd-1.2.0.25642124-images/vcf-service-argocd-ga-1.2.0-argocd-1.2.0.25642124.tar](https://depot01.aclab.uk/PROD/COMP/VCF_SERVICE_ARGOCD/vcf-service-argocd-1.2.0.25642124-images/vcf-service-argocd-ga-1.2.0-argocd-1.2.0.25642124.tar)

Download the file and save it somewhere locally, log into the VCF-A provider, go to Service Management > Partner Services and upload the file.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-127.png)

Once done there will be a shiny new ArgoCD service tile.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-129-1024x233.png)

Click install on the tile, accept the certificates.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-130-1024x348.png)

Decide what regions you want to deploy to, for my lab I left the default of all current and new regions.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-132-1024x342.png)

I can’t find any documentation (yet) on the service properties configurations, so left them default. Click Next, Review and finish.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-133-1024x434.png)

We can watch the install from VCF-A, as with Harbor a supervisor service will also be deployed automatically. I did get some transitory errors which I wasnt able to screen capture, I think the bootstrap of the service hadn’t quite completed the creation of some secrets, however after a few seconds the install continued and completed.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-136.png)

This was also reflected in vSphere.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-134-1024x347.png)

If you log into the organisation portal, you will see a new GitOps area under Build and Deploy > Services, which is where you can build ArgoCD instances. We will do this later.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-152.png)

### Secret Store Service

Secret Store service is based on OpenBao, a community driven fork of HashiCorp Vault. The service allows you to store sensitive key/value pairs in an encrypted database. Encryption occurs prior to writing them to persistent storage, meaning stealing the persistent storage is not enough to gain access to the sensitive information. The key highlights are:

- Secure Secret Storage

- Dynamic Secrets

- Data Encryption

- Identity Based Acccess

- Leasing and Renewal

- Revocation

To deploy Secret Store head to service management within the system/provider organisation > service management. Click install on the Secret Store Service tile.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-245-1024x503.png)

Accept the default certificates and continue.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-246-1024x407.png)

Deploy to a specific or all regions, in my case I will deploy to all regions.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-247.png)

Accept the default inputs and click Next.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-248.png)

Review and submit.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-249-1024x354.png)

After a short period of time the service will install and will be reflected as a Supervisor service in vSphere.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-250-1024x373.png)

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-251-1024x183.png)

### AVI Load Balancer

To allow consumption of AVI, go to Organisations > Click the organisation > Load Balancing, click the setup AVI load balancing button.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-140-1024x520.png)

Specify the number of service engines which can be consumed, as this is a small lab, I will enter only two. Click Next.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-141.png)

Review and click Create.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-142.png)

## VCF-A Organisation Setup

### VPC settings

Log into the organisation from the provider side by clicking the small arrow to right Organisations.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-137.png)

Go to Networking > Virtual Private Clouds > DHCP settings. Note that the three tabs here are very much what you see in NSX, just laid our differently. Edit the configuration.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-138.png)

Drop in DHCP and NTP which will be useful for DHCP backed services. If you have an external DHCP sever, this is where you configure relay/ip helper configurations so DHCP requests can be forwarded. Click Save.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-139.png)

Under advanced when editing the VPC, take note of the load balancing flag, this must be enabled in order for the organisation to consume the AVI load balancer.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-151.png)

### AVI Load Balancer

To allow the AVI load balancer to be consumed we need a SE group for this particular organisation. From Manage and Govern > AVI Load Balancer > Service Engine Group click New Service Engine Group.]

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-145.png)

Specify the settings you want and click create. I’ve gone with an active/active setup ubsing the default settings.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-146.png)

If we login to AVI directly we can see what, it’s created. Under the aclab tenant in AVI we see a new SE group.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-147.png)

### Namespaces

We have a default namespace for the new org, which is not labelled well. From Manage and Govern > Namespaces delete it.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-148-1024x327.png)

Create a new namespace, the namespace class will determine CPU limits, reservations, VM and storage classes and content libraries. This is in effect the same configuration you would ordinarily apply manually to a supervisor namespace. It’s just been done through the VCF-A interface. Enter your desired configuration and click Create.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-160-1024x874.png)

Note the namespace class will consume resources from the region for example if I try to deploy 2 x large namespaces there is not enough resource to deploy both. This is because the combined limit of 40000MHz x 2 is more than 68000MHz that my region has. If you want to tailor things, you can play with namespace classes and make them fit better for what you plan to deploy. For my lab I will simply say small for each namespace.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-159-1024x136.png)

After a few seconds the namespace will be created. If you look in the Supervisor in vSphere, you will see that it has auto configured things via the namespace class and other options we selected. The name has a random five characters after it – this is to mitigation name conflicts across VCF-A organisations.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-150-1024x283.png)

Create a second namespace for the organisational ArgoCD instance. You can deploy multiple ArgoCD instances depending on your needs, placing it in a unified organisational namespace makes sense for my lab scenario.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-161-1024x874.png)

These then nicely show in both vSphere and VCF-A.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-162-1024x156.png)

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-163-1024x215.png)

### Identity Provider

For the organisation itself, as this is multi-tenant, the link to VCF Identity Broker is not configured by default. It may be that the tenant has an entirely different IdP. It is supported to use the provider OIDC with the Identity Broker, but for simplicity in the lab, we will configure LDAPS.

First from the provider goto Administration > Certificate Management and import our Microsoft PKI root certificates. This will permit the LDAPS without errors.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-157-1024x323.png)

From the organisation context, go to Administer > Connections > Identity Providers > LDAP > Configure > Change the LDAP options to custom LDAP service and click Save.

![](https://amayacitta.co.uk/wp-content/uploads/2026/06/image-263.png)

Go to Custom LDAP and enter the details that match your environment. In mine, I have separate OUs for users and groups; there is no way to specify these, so I have simply bound to the top-level domain. Click save.

![](https://amayacitta.co.uk/wp-content/uploads/2026/06/image-264.png)

Edit the custom LDAP connection and change the button label to something preferable.

![](https://amayacitta.co.uk/wp-content/uploads/2026/06/image-266.png)

From Administer > Access Control > Groups, click Import Groups. Select a group and assign the role.

![](https://amayacitta.co.uk/wp-content/uploads/2026/06/image-265.png)

If we open an In-Private browser session, we can test the login.

![](https://amayacitta.co.uk/wp-content/uploads/2026/06/image-267.png)

### ArgoCD Instance

Head to Build and Deploy > Services > GitOps and create a new ArgoCD instance.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-153.png)

Form prior blog articles I have a [two-teir Microsoft PKI](https://amayacitta.co.uk/perfect-pki-part-1/), to which I have issued a wildcard certificate for *.aclab.uk. I have done a cat | base64 encoding of each of the certificates and pasted them in. Click Next.

```bash
## cat out pem certs for the argocd instance
cat aclabuk_wildcard_microsoft_issued_private.pem | base64
cat aclabuk_wildcard_microsoft_issued_public.pem | base64
cat Sub01-chained.pem | base64
```

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-189-1024x992.png)

Under OIDC and RBAC integrate with VCF-A OIDC and add additional groups. These ultimately are coming from my AD lab environment. Click Next, confirm and create.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-155.png)

Click next, review and then click Create ArgoCD Instance.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-165.png)

This will spin up an instance in the selected namespace, which in my case was argocd-8xshq. To figure out how to map DNS, go into the supervisor and look at services, the service for ArgoCD is deployed with type LoadBalancer, meaning it will grab an IP address from AVI. You can see this from the Supervisor interface in vSphere or just look at the AVI tenant.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-166-1024x176.png)

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-167-1024x188.png)

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-192.png)

To plumb it in I need to add the below to my DNS server.

```bash
## add forward and reverse records for VCF-A
/ip dns static add address=10.166.112.17 comment="ArgoCD in ACLAB Tenant" name=argocd.aclab.uk type=A
```

Just like with OpenShift GitOps, we now get nicely integrated OIDC authentication with ArgoCD.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-168-1024x380.png)

You can simply lick the Login via VCF Automation and authentically will automatically happen using OIDC. Because we mapped the group to the admin role, we will have full admin access.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-190.png)

Inside the VCF-A tenant > Administer > Connections > OIDC services, you will see a pre-created OIDC relying party configuration, which was setup as part of the creation of the ArgoCD instance.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-169-1024x534.png)

Under Build and Deploy > Services > GitOps > Click the deployed instance > scope > attach the existing VKS-Cluster namespace we created earlier.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-170-1024x564.png)

Login to ArgoCD, in my case, to show how its done, I will connect using the local credential, this can be found by running the below when authenticated against the supervisor.

```bash
## clear old vcf cli config cache
rm ~/.config/vcf/config.yaml

## connect to supervisor
vcf context create sup01 --endpoint sup01.aclab.uk --username administrator@vsphere.local --insecure-skip-tls-verify --auth-type basic

## switch context, this will auto deploy vcf cli plugins
vcf context use sup01:argocd-8xshq

## grab the argocd local admin user password
kubectl get secret -n argocd-8xshq argocd-initial-admin-secret -o jsonpath='{.data.password}' | base64 -d
```

Once this has been grabbed, you can login with the standard ArgoCD CLI command, however there is a plugin inside VCF CLI which is preferred. From the VCF Organisation logged in as a user (not as admin from the provider) go to My account in the top right.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-171.png)

Create a new API token to authenticate using VCF client. Copy the token generated somewhere safe.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-172.png)

Login to VCF Automation using VCF CLI.

```bash
## create context for vcf-a organisation
vcf context create auto01 --endpoint auto01.aclab.uk --insecure-skip-tls-verify --type cci --tenant-name aclab --api-token AeGm80SWaFyLo4zMenvaD2uXQlBX1JbG

## swtich to the context
vcf context use auto01:argocd-8xshq:default-project
```

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-173-1024x315.png)

Now log in to ArgoCD using the VCF CLI plugin.

```bash
## Login to argocd cli using vcf cli
vcf argocd login argocd.aclab.uk --sso

## confirm the argocd instance is present
vcf argocd instance list
```

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-174-1024x163.png)

### VKS Cluster Deployment

At this point, we can deploy VKS clusters. We can do this via ArgoCD or via VCF-A directly. To keep things simple, in this article I will do the deployment via VCF-A directly. A later article will go into using ArgoCD VCF Service to deploy VKS clusters.

Note that although you can create public subnets within VCF-A, you cannot select them for use with VKS clusters. Each VKS cluster will by default, be attached to a private subnet; as such, pods are routable, but only within the chosen VPC for the given namespace within the given VCF-A organisation.

From the VCF-A organisation go to Build and deploy > Services > Select the VKS Cluster Namesapce > Kubernetes > Create > Select custom configuration. Click Next.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-183-1024x607.png)

Under General settings, enter the VKS cluster name, Cluster Class (we upgraded this earlier) and also the approved VKR (vSphere Kubernetes Release). Under size, I will only pick xsmall, as things are getting tight in my home lab.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-184.png)

Select the default storage class and mount /var/lib/containerd for cached container images. Also specify which storage classes are used and which one is the default. For production environments, you’ll want this to be fairly large.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-177-1024x618.png)

Under the network, we can leverage [Multus](https://github.com/k8snetworkplumbingwg/multus-cni) to attach more than one NIC. This may be needed for high-performance or sensitive workloads that require direct connectivity to a particular network. We can also select either Antrea, Calico or Cilium for the CNI. We will stick with the default Antrea, which is generally preferred for Broadcom as it has tight integration with NSX.

Additionally, we can specify the internal pod, service CIDR and service domain. Unless you are advertising these to the underlay or they happen to conflict with other networks in your environment, I would leave them as they are.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-178-1024x602.png)

Under the control plane, specify 1, 3 or 5. As the control plane uses etcd, which has a quorum model, it’s generally recommended to go with 3. The industry is moving to 5 so that there can be a failed node and a maintenance event concurrently. For my lab, I will go with 1 for resource reasons.

The override tab allows you to play around with a ton of settings. Prior to VCF-A, these were controllable via the clusterAPI spec; now they are easily configured in VCF-A. Later, when we deploy via ArgoCD, we will want to declaratively define the cluster, so we can capture the YAML from this wizard rather than writing it by hand like we used to. This makes things a lot easier.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-179.png)

Under node pools, we will leave it as the default. You can otherwise edit this if you want more than one node, or more than one pool for various purposes. The advanced setting unlocks a ton of settings, like for the control plane nodes earlier. For the lab, I will leave these at default.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-180.png)

Review, confirm and click finish. Importantly, you can copy the YAML out for later.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-182-1024x306.png)

Once done, the VKS cluster will begin its deployment within the namespace we created earlier in this VCF-A organisation. If we look in vCenter, you’ll see the VKS cluster spawn in the namespace like normal, it just happens to be a VCF-A namespace.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-185.png)

Once the control plane node is instantiated it will spawn the worker node.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-186.png)

Under the hood, this is a private VPC subnet, attached to the ‘aclab’ NSX project, within a shared VPC. The VPC is shared because earlier when we added the namespace into VCF-A, this is what we selected. We can of course create new VPC’s per namespace, the choice is ours.

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-187.png)

At this point we can login using normal VCF login commands.

```bash
## login to vks cluster
vcf context create sup01 --endpoint sup01.aclab.uk --username administrator@vsphere.local --insecure-skip-tls-verify --workload-cluster-name vks-cluster-01 --workload-cluster-namespace vks-clusters-w33y7  --auth-type basic

## switch context
vcf context use vks-cluster-01:vks-cluster-01

## get nodes
k get nodes
```

![](https://amayacitta.co.uk/wp-content/uploads/2026/09/image-188.png)

## Conclusion

If you read this far, well done. We have just completed the following:

- NSX Edge enablement

- AVI deploy and configure

- Supervisor deploy and configure

- VCF Automation All Apps deploy and configure

- VCF Services for Regional Harbor and ArgoCD

- Deployed a VCF-A Organisation with Identity, ArgoCD and VKS Cluster

At this point we should probably reflect on how ArgoCD and OpenBau can serve us better. We haven’t really used them other than doing a vanilla deployment. The ideal situation is that ArgoCD manages everything, we connect ArgoCD to Git on the main branch, enable branch protection and then on merge/PR ArgoCD can take care of standing up and configuring VKS clusters. OpenBau can store and serve sensitive information for applications and platform components.

We can also connect ArgoCD to the subordinate VKS clusters, so the VKS cluster bootstrap and applications are all driven by CD via a hub ArgoCD instance.

This is for another day; this article is big enough as it is!
